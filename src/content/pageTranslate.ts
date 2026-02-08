import {
  DEFAULT_PAGE_TRANSLATE_SETTINGS,
  getPageTranslateSettings,
  savePageTranslateSettings
} from '../shared/storage';
import {
  getBrowserPreferredLanguages,
  resolveTargetLanguageCode
} from '../shared/languages';
import { detectLanguageCodeFromText } from '../shared/mockTranslator';
import { APP_GRADIENTS, APP_THEME } from '../shared/appTheme';
import { sendRuntimeMessage } from '../shared/runtime';
import type {
  PageTranslateControlAction,
  PageTranslateSettings,
  TranslateProvider
} from '../shared/types';

const PAGE_TRANSLATE_BAR_ID = 'diipl-page-translate-bar';
const MAX_SEGMENTS_PER_BATCH = 40;
const MAX_BATCH_BYTES = 100 * 1024;
const MAX_CONCURRENCY = 2;
const MIN_TEXT_LENGTH = 2;
const MAX_RETRY_COUNT = 3;

const EXCLUDED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'CODE',
  'PRE',
  'TEXTAREA'
]);

const NOISE_TEXT_PATTERN = /^[\p{P}\p{S}\d\s]+$/u;

type QueuePriority = 'high' | 'normal' | 'low';

interface TranslationNodeState {
  id: string;
  originalText: string;
  translatedText: string | null;
}

interface TranslationBarElements {
  container: HTMLDivElement;
  status: HTMLDivElement;
  progress: HTMLDivElement;
  progressTrack: HTMLDivElement;
  progressFill: HTMLDivElement;
  config: HTMLDivElement;
  pauseResumeButton: HTMLButtonElement;
  toggleOriginalButton: HTMLButtonElement;
}

export class PageTranslateController {
  private settings: PageTranslateSettings = DEFAULT_PAGE_TRANSLATE_SETTINGS;
  private isActive = false;
  private isPaused = false;
  private showingOriginal = false;
  private autoStartEvaluated = false;
  private sessionId = 0;

  private readonly queues: Record<QueuePriority, Text[]> = {
    high: [],
    normal: [],
    low: []
  };

  private readonly queuedNodes = new Set<Text>();
  private readonly processingNodes = new Set<Text>();
  private readonly retryCountById = new Map<string, number>();
  private readonly nodeStateMap = new Map<Text, TranslationNodeState>();
  private readonly translationCache = new Map<string, string>();

  private observer: MutationObserver | null = null;
  private workerCount = 0;
  private translatedSegments = 0;
  private barElements: TranslationBarElements | null = null;
  private statusDetail = '';
  private completionNotifiedSession = -1;

  private readonly encoder = new TextEncoder();

  constructor(private readonly notify: (message: string) => void) {}

  async initialize(): Promise<void> {
    await this.reloadSettings();
    this.setupStorageListener();
    await this.maybeAutoTranslate();
  }

  async handleAction(action: PageTranslateControlAction): Promise<void> {
    switch (action) {
      case 'start':
        await this.start('manual');
        break;
      case 'pause':
        this.pause();
        break;
      case 'resume':
        this.resume();
        break;
      case 'toggle-original':
        this.toggleOriginal();
        break;
      case 'retranslate':
        await this.retranslate();
        break;
      case 'close':
        this.close();
        break;
      default:
        break;
    }
  }

  private setupStorageListener(): void {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') {
        return;
      }

      if ('diipl.pageTranslateSettings' in changes) {
        void this.reloadSettings();
      }
    });
  }

  private async reloadSettings(): Promise<void> {
    this.settings = await getPageTranslateSettings();
    this.updateBar();
  }

  private async maybeAutoTranslate(): Promise<void> {
    if (this.autoStartEvaluated) {
      return;
    }

    this.autoStartEvaluated = true;

    if (!this.settings.enabled) {
      return;
    }

    if (!document.body) {
      return;
    }

    const host = window.location.hostname.toLowerCase();
    if (this.settings.excludedHosts.includes(host)) {
      return;
    }

    const pageLang = this.detectPageLanguage();
    if (!pageLang) {
      return;
    }

    if (this.settings.autoTranslateLanguages.includes(pageLang)) {
      await this.start('auto', `${pageLang.toUpperCase()}ページのため自動翻訳しました`);
    }
  }

  private async start(
    reason: 'manual' | 'auto',
    detailMessage?: string
  ): Promise<void> {
    if (!document.body) {
      this.notify('このページでは翻訳対象を見つけられませんでした。');
      return;
    }

    await this.reloadSettings();

    if (reason === 'auto' && !this.settings.enabled) {
      return;
    }

    const host = window.location.hostname.toLowerCase();
    if (reason === 'auto' && this.settings.excludedHosts.includes(host)) {
      return;
    }

    this.isActive = true;
    this.isPaused = false;
    this.showingOriginal = false;
    this.statusDetail = detailMessage ?? '';
    this.sessionId += 1;
    this.completionNotifiedSession = -1;

    this.ensureBar();
    this.startObserving();

    const collected = this.collectTextNodes(document.body, 'normal');
    if (collected === 0 && this.nodeStateMap.size === 0) {
      this.statusDetail = '翻訳対象のテキストが見つかりませんでした';
      this.updateBar();
      return;
    }

    if (reason === 'manual' && !detailMessage) {
      this.statusDetail = 'ページ翻訳を開始しました';
      this.notify('ページ翻訳を開始しました。画面上部のバーで進捗を確認できます。');
    } else if (reason === 'auto' && detailMessage) {
      this.notify(detailMessage);
    }

    this.updateBar();
    this.processQueue();
  }

  private pause(): void {
    if (!this.isActive) {
      return;
    }

    this.isPaused = true;
    this.statusDetail = '翻訳を一時停止中';
    this.updateBar();
  }

  private resume(): void {
    if (!this.isActive) {
      return;
    }

    this.isPaused = false;
    this.statusDetail = '翻訳を再開しました';
    this.updateBar();
    this.processQueue();
  }

  private toggleOriginal(): void {
    if (!this.isActive) {
      return;
    }

    this.showingOriginal = !this.showingOriginal;

    for (const [node, state] of this.nodeStateMap) {
      if (!node.isConnected) {
        continue;
      }

      if (this.showingOriginal) {
        node.textContent = state.originalText;
      } else if (state.translatedText !== null) {
        node.textContent = state.translatedText;
      }
    }

    this.statusDetail = this.showingOriginal
      ? '原文表示に切り替えました'
      : '翻訳表示に切り替えました';

    this.updateBar();

    if (!this.showingOriginal) {
      this.processQueue();
    }
  }

  private async retranslate(): Promise<void> {
    if (!this.isActive) {
      await this.start('manual');
      return;
    }

    this.sessionId += 1;
    this.completionNotifiedSession = -1;
    this.isPaused = false;
    this.showingOriginal = false;
    this.workerCount = 0;

    this.clearQueues();
    this.retryCountById.clear();
    this.translationCache.clear();

    this.translatedSegments = 0;

    for (const [node, state] of this.nodeStateMap) {
      state.translatedText = null;
      if (node.isConnected) {
        node.textContent = state.originalText;
        this.enqueueNode(node, this.resolvePriority(node));
      }
    }

    this.statusDetail = '再翻訳を開始しました';
    this.notify('再翻訳を開始しました。画面上部のバーで進捗を確認できます。');
    this.updateBar();
    this.processQueue();
  }

  private close(): void {
    if (!this.isActive) {
      this.removeBar();
      return;
    }

    this.isActive = false;
    this.isPaused = false;
    this.sessionId += 1;
    this.completionNotifiedSession = -1;

    this.stopObserving();
    this.clearQueues();
    this.workerCount = 0;

    this.removeBar();
  }

  private clearQueues(): void {
    this.queues.high.length = 0;
    this.queues.normal.length = 0;
    this.queues.low.length = 0;
    this.queuedNodes.clear();
    this.processingNodes.clear();
  }

  private startObserving(): void {
    if (this.observer) {
      return;
    }

    const observeTarget = this.resolveObserveTarget();
    if (!observeTarget) {
      return;
    }

    this.observer = new MutationObserver((mutations) => {
      if (!this.isActive || this.isPaused) {
        return;
      }

      let added = 0;

      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((addedNode) => {
          added += this.collectTextNodes(addedNode, 'normal');
        });
      });

      if (added > 0 && !this.showingOriginal) {
        this.statusDetail = `新規テキストを検知: ${added} 件`;
        this.updateBar();
        this.processQueue();
      }
    });

    try {
      this.observer.observe(observeTarget, {
        childList: true,
        subtree: true
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const targetLabel =
        observeTarget instanceof Element
          ? `<${observeTarget.tagName.toLowerCase()}>`
          : '#document';
      console.warn(
        `[diipl] failed to initialize mutation observer: ${message} (target: ${targetLabel})`
      );
      this.observer = null;
    }
  }

  private stopObserving(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  private collectTextNodes(root: Node, defaultPriority: QueuePriority): number {
    if (!this.isObservableNode(root)) {
      return 0;
    }

    if (!root.isConnected) {
      return 0;
    }

    const candidates: Text[] = [];

    if (root.nodeType === Node.TEXT_NODE) {
      candidates.push(root as Text);
    } else if (root.nodeType === Node.ELEMENT_NODE || root === document.body) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        candidates.push(current as Text);
        current = walker.nextNode();
      }
    }

    let collected = 0;

    for (const textNode of candidates) {
      if (!this.shouldTranslateNode(textNode)) {
        continue;
      }

      const isNew = this.registerNode(textNode);
      const state = this.nodeStateMap.get(textNode);
      if (!state) {
        continue;
      }

      if (state.translatedText === null) {
        this.enqueueNode(
          textNode,
          defaultPriority === 'normal' ? this.resolvePriority(textNode) : defaultPriority
        );
        collected += 1;
        continue;
      }

      if (isNew) {
        this.enqueueNode(textNode, this.resolvePriority(textNode));
        collected += 1;
      }
    }

    this.updateBar();

    return collected;
  }

  private resolveObserveTarget(): Node | null {
    const candidates: unknown[] = [document.body, document.documentElement, document];

    for (const candidate of candidates) {
      if (!this.isObservableNode(candidate)) {
        continue;
      }

      if ('isConnected' in candidate && candidate.isConnected === false) {
        continue;
      }

      return candidate;
    }

    return null;
  }

  private isObservableNode(value: unknown): value is Node {
    if (!(value instanceof Node)) {
      return false;
    }

    const ownerDocument =
      value.nodeType === Node.DOCUMENT_NODE ? (value as Document) : value.ownerDocument;
    if (!ownerDocument) {
      return false;
    }

    return ownerDocument === document && ownerDocument.defaultView === window;
  }

  private shouldTranslateNode(node: Text): boolean {
    if (!node.isConnected) {
      return false;
    }

    const rawText = node.textContent;
    if (!rawText) {
      return false;
    }

    const text = rawText.trim();

    if (text.length < MIN_TEXT_LENGTH) {
      return false;
    }

    if (NOISE_TEXT_PATTERN.test(text)) {
      return false;
    }

    const parent = node.parentElement;
    if (!parent) {
      return false;
    }

    if (parent.closest('[data-diipl-ignore="true"]')) {
      return false;
    }

    if (parent.closest('#diipl-quickbar-root, #diipl-toast-root')) {
      return false;
    }

    if (parent.closest('[translate="no"], .notranslate')) {
      return false;
    }

    if (parent.closest('[contenteditable="true"], [contenteditable="plaintext-only"]')) {
      return false;
    }

    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      (active.matches('input, textarea') || active.isContentEditable) &&
      active.contains(parent)
    ) {
      return false;
    }

    let element: HTMLElement | null = parent;

    while (element) {
      if (EXCLUDED_TAGS.has(element.tagName)) {
        return false;
      }
      element = element.parentElement;
    }

    return true;
  }

  private registerNode(node: Text): boolean {
    const text = node.textContent ?? '';
    const current = this.nodeStateMap.get(node);

    if (!current) {
      this.nodeStateMap.set(node, {
        id: crypto.randomUUID(),
        originalText: text,
        translatedText: null
      });
      return true;
    }

    if (current.translatedText !== null && text === current.translatedText) {
      return false;
    }

    if (current.originalText !== text) {
      if (current.translatedText !== null) {
        this.translatedSegments = Math.max(0, this.translatedSegments - 1);
      }
      current.originalText = text;
      current.translatedText = null;
      return true;
    }

    return false;
  }

  private resolvePriority(node: Text): QueuePriority {
    const parent = node.parentElement;
    if (!parent) {
      return 'low';
    }

    const rect = parent.getBoundingClientRect();

    const isInViewport =
      rect.bottom >= 0 &&
      rect.right >= 0 &&
      rect.top <= window.innerHeight &&
      rect.left <= window.innerWidth;

    if (isInViewport) {
      return 'high';
    }

    const isNearViewport =
      rect.bottom >= -window.innerHeight * 0.5 && rect.top <= window.innerHeight * 1.5;

    return isNearViewport ? 'normal' : 'low';
  }

  private enqueueNode(node: Text, priority: QueuePriority): void {
    if (this.queuedNodes.has(node) || this.processingNodes.has(node)) {
      return;
    }

    this.queues[priority].push(node);
    this.queuedNodes.add(node);
  }

  private dequeueNode(): Text | null {
    const priorities: QueuePriority[] = ['high', 'normal', 'low'];

    for (const priority of priorities) {
      const queue = this.queues[priority];
      while (queue.length > 0) {
        const candidate = queue.shift();
        if (!candidate) {
          continue;
        }

        this.queuedNodes.delete(candidate);

        if (!candidate.isConnected) {
          continue;
        }

        const state = this.nodeStateMap.get(candidate);
        if (!state || state.translatedText !== null) {
          continue;
        }

        this.processingNodes.add(candidate);
        return candidate;
      }
    }

    return null;
  }

  private dequeueBatch(): Text[] {
    const batch: Text[] = [];
    let payloadBytes = 0;

    while (batch.length < MAX_SEGMENTS_PER_BATCH) {
      const node = this.dequeueNode();
      if (!node) {
        break;
      }

      const state = this.nodeStateMap.get(node);
      if (!state) {
        this.processingNodes.delete(node);
        continue;
      }

      const bytes = this.encoder.encode(state.originalText).byteLength;
      if (batch.length > 0 && payloadBytes + bytes > MAX_BATCH_BYTES) {
        this.processingNodes.delete(node);
        this.enqueueNode(node, 'high');
        break;
      }

      payloadBytes += bytes;
      batch.push(node);
    }

    return batch;
  }

  private processQueue(): void {
    if (!this.isActive || this.isPaused || this.showingOriginal) {
      this.updateBar();
      return;
    }

    while (this.workerCount < MAX_CONCURRENCY) {
      const batch = this.dequeueBatch();
      if (batch.length === 0) {
        break;
      }

      const currentSession = this.sessionId;
      this.workerCount += 1;

      void this.processBatch(batch, currentSession).finally(() => {
        this.workerCount = Math.max(0, this.workerCount - 1);
        this.updateBar();

        if (this.isActive && !this.isPaused) {
          this.processQueue();
        }
      });
    }

    this.updateBar();
  }

  private async processBatch(batch: Text[], sessionId: number): Promise<void> {
    const states = batch
      .map((node) => ({
        node,
        state: this.nodeStateMap.get(node)
      }))
      .filter((value): value is { node: Text; state: TranslationNodeState } => Boolean(value.state));

    if (states.length === 0) {
      batch.forEach((node) => {
        this.processingNodes.delete(node);
      });
      return;
    }

    try {
      const translated = await this.translateBatch(states.map((value) => value.state.originalText));

      if (sessionId !== this.sessionId) {
        states.forEach(({ node }) => {
          this.processingNodes.delete(node);
        });
        return;
      }

      states.forEach(({ node, state }, index) => {
        const translatedText = translated[index] ?? state.originalText;

        if (state.translatedText === null) {
          this.translatedSegments += 1;
        }

        state.translatedText = translatedText;
        this.retryCountById.delete(state.id);

        if (node.isConnected && !this.showingOriginal) {
          node.textContent = translatedText;
        }

        this.processingNodes.delete(node);
      });

      this.statusDetail = '';
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : '翻訳に失敗しました';
      states.forEach(({ node, state }) => {
        this.processingNodes.delete(node);

        const retryCount = this.retryCountById.get(state.id) ?? 0;
        if (retryCount < MAX_RETRY_COUNT) {
          this.retryCountById.set(state.id, retryCount + 1);

          const delay = 250 * 2 ** retryCount;
          window.setTimeout(() => {
            if (!this.isActive || this.isPaused || this.showingOriginal) {
              return;
            }
            this.enqueueNode(node, 'high');
            this.processQueue();
          }, delay);
          return;
        }

        this.statusDetail = errorMessage;
      });
    }
  }

  private async translateBatch(texts: string[]): Promise<string[]> {
    const provider = this.settings.provider;
    const model = this.settings.modelByProvider[provider] ?? 'unknown-model';
    const targetLanguage = resolveTargetLanguageCode(
      this.settings.defaultTargetLang,
      getBrowserPreferredLanguages()
    );

    const translatedTexts = Array<string>(texts.length);
    const uncachedTexts: string[] = [];
    const uncachedIndexes: number[] = [];

    texts.forEach((text, index) => {
      const sourceLanguage = detectLanguageCodeFromText(text);
      const cacheKey = this.createCacheKey({
        provider,
        model,
        sourceLanguage,
        targetLanguage,
        text
      });

      const cached = this.translationCache.get(cacheKey);
      if (cached) {
        translatedTexts[index] = cached;
        return;
      }

      uncachedTexts.push(text);
      uncachedIndexes.push(index);
    });

    if (uncachedTexts.length > 0) {
      const response = await sendRuntimeMessage<{ translations: string[] }>({
        type: 'TRANSLATE_PAGE_SEGMENTS',
        payload: {
          texts: uncachedTexts,
          sourceUrl: window.location.href
        }
      });

      if (!response.ok) {
        throw new Error(response.error);
      }

      uncachedIndexes.forEach((index, uncachedIndex) => {
        const original = texts[index] ?? '';
        const translated = response.data.translations[uncachedIndex]?.trim() || original;
        translatedTexts[index] = translated;

        const sourceLanguage = detectLanguageCodeFromText(original);
        const cacheKey = this.createCacheKey({
          provider,
          model,
          sourceLanguage,
          targetLanguage,
          text: original
        });

        this.translationCache.set(cacheKey, translated);
      });
    }

    return translatedTexts.map((text, index) => {
      if (text) {
        return text;
      }

      const original = texts[index] ?? '';
      const sourceLanguage = detectLanguageCodeFromText(original);
      const cacheKey = this.createCacheKey({
        provider,
        model,
        sourceLanguage,
        targetLanguage,
        text: original
      });

      const cached = this.translationCache.get(cacheKey);
      return cached ?? original;
    });
  }

  private createCacheKey(input: {
    provider: TranslateProvider;
    model: string;
    sourceLanguage: string;
    targetLanguage: string;
    text: string;
  }): string {
    return `${input.provider}:${input.model}:${input.sourceLanguage}:${input.targetLanguage}:${this.hashText(input.text)}`;
  }

  private hashText(text: string): string {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash +=
        (hash << 1) +
        (hash << 4) +
        (hash << 7) +
        (hash << 8) +
        (hash << 24);
    }
    return (hash >>> 0).toString(16);
  }

  private ensureBar(): void {
    if (this.barElements?.container.isConnected) {
      return;
    }

    const container = document.createElement('div');
    container.id = PAGE_TRANSLATE_BAR_ID;
    container.dataset.diiplIgnore = 'true';
    container.setAttribute('translate', 'no');
    container.style.position = 'fixed';
    container.style.top = '12px';
    container.style.left = '50%';
    container.style.transform = 'translateX(-50%)';
    container.style.width = 'min(920px, calc(100vw - 20px))';
    container.style.zIndex = '2147483647';
    container.style.padding = '10px 12px';
    container.style.borderRadius = '14px';
    container.style.border = `1px solid ${APP_THEME.border}`;
    container.style.background = APP_GRADIENTS.barBackground;
    container.style.boxShadow = '0 12px 30px rgba(47, 61, 115, 0.25)';
    container.style.display = 'grid';
    container.style.gap = '8px';
    container.style.fontFamily = 'Noto Sans JP, Hiragino Sans, sans-serif';
    container.style.color = APP_THEME.text;

    const status = document.createElement('div');
    status.style.fontSize = '13px';
    status.style.fontWeight = '700';

    const progress = document.createElement('div');
    progress.style.fontSize = '12px';
    progress.style.color = APP_THEME.textMuted;

    const progressTrack = document.createElement('div');
    progressTrack.style.width = '100%';
    progressTrack.style.height = '8px';
    progressTrack.style.borderRadius = '999px';
    progressTrack.style.background = '#d9ebf9';
    progressTrack.style.overflow = 'hidden';

    const progressFill = document.createElement('div');
    progressFill.style.width = '0%';
    progressFill.style.height = '100%';
    progressFill.style.borderRadius = '999px';
    progressFill.style.background = APP_GRADIENTS.progressActive;
    progressFill.style.transition = 'width 180ms ease';

    progressTrack.appendChild(progressFill);

    const config = document.createElement('div');
    config.style.fontSize = '11px';
    config.style.color = APP_THEME.textMuted;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.flexWrap = 'wrap';
    actions.style.gap = '8px';

    const pauseResumeButton = this.createActionButton('一時停止', () => {
      void this.handleAction(this.isPaused ? 'resume' : 'pause');
    });

    const toggleOriginalButton = this.createActionButton('原文表示', () => {
      void this.handleAction('toggle-original');
    });

    const retranslateButton = this.createActionButton('再翻訳', () => {
      void this.handleAction('retranslate');
    });

    const excludeHostButton = this.createActionButton('このサイトを翻訳しない', () => {
      void this.excludeCurrentHost();
    });

    const closeButton = this.createActionButton('閉じる', () => {
      void this.handleAction('close');
    });

    actions.append(
      pauseResumeButton,
      toggleOriginalButton,
      retranslateButton,
      excludeHostButton,
      closeButton
    );

    container.append(status, progress, progressTrack, config, actions);
    document.documentElement.appendChild(container);

    this.barElements = {
      container,
      status,
      progress,
      progressTrack,
      progressFill,
      config,
      pauseResumeButton,
      toggleOriginalButton
    };
  }

  private createActionButton(
    label: string,
    onClick: () => void
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.minHeight = '44px';
    button.style.padding = '0 12px';
    button.style.borderRadius = '10px';
    button.style.border = `1px solid ${APP_THEME.border}`;
    button.style.background = APP_THEME.skySoft;
    button.style.color = APP_THEME.text;
    button.style.fontSize = '12px';
    button.style.fontWeight = '700';
    button.style.cursor = 'pointer';
    button.addEventListener('click', onClick);
    return button;
  }

  private removeBar(): void {
    this.barElements?.container.remove();
    this.barElements = null;
  }

  private updateBar(): void {
    if (!this.barElements) {
      return;
    }

    const totalSegments = this.countConnectedSegments();
    const pendingSegments =
      this.queues.high.length + this.queues.normal.length + this.queues.low.length;
    const hasActiveWork =
      pendingSegments > 0 || this.processingNodes.size > 0 || this.workerCount > 0;
    const completedSegments = Math.min(this.translatedSegments, totalSegments);

    let statusTitle = 'このページを翻訳';

    if (!this.isActive) {
      statusTitle = 'ページ翻訳を停止中';
    } else if (this.isPaused) {
      statusTitle = '翻訳を一時停止中';
    } else if (hasActiveWork) {
      statusTitle = '翻訳中';
    } else {
      statusTitle = '翻訳完了';
    }

    const detail = this.statusDetail ? ` - ${this.statusDetail}` : '';
    this.barElements.status.textContent = `${statusTitle}${detail}`;

    this.barElements.progress.textContent = `進捗: ${completedSegments}/${totalSegments} セグメント`;

    if (!this.isActive || totalSegments === 0) {
      this.barElements.progressFill.style.width = '0%';
    } else {
      const progressPercent = Math.min(
        100,
        Math.max(0, Math.round((completedSegments / totalSegments) * 100))
      );
      this.barElements.progressFill.style.width = `${progressPercent}%`;
    }

    if (this.isPaused) {
      this.barElements.progressFill.style.background = APP_THEME.paused;
    } else if (hasActiveWork) {
      this.barElements.progressFill.style.background = APP_GRADIENTS.progressActive;
    } else {
      this.barElements.progressFill.style.background = APP_THEME.success;
    }

    const sourceLabel = this.detectPageLanguage()?.toUpperCase() ?? 'AUTO';
    const resolvedTargetLanguage = resolveTargetLanguageCode(
      this.settings.defaultTargetLang,
      getBrowserPreferredLanguages()
    );
    const targetLabel =
      this.settings.defaultTargetLang === 'auto'
        ? `AUTO(${resolvedTargetLanguage.toUpperCase()})`
        : resolvedTargetLanguage.toUpperCase();
    const model = this.settings.modelByProvider[this.settings.provider] ?? 'unknown-model';

    this.barElements.config.textContent = `言語: ${sourceLabel} -> ${targetLabel} | Provider: ${this.settings.provider} | Model: ${model}`;

    this.barElements.pauseResumeButton.textContent = this.isPaused ? '再開' : '一時停止';
    this.barElements.toggleOriginalButton.textContent = this.showingOriginal
      ? '翻訳表示'
      : '原文表示';

    if (
      this.isActive &&
      !this.isPaused &&
      !hasActiveWork &&
      totalSegments > 0 &&
      this.completionNotifiedSession !== this.sessionId
    ) {
      this.completionNotifiedSession = this.sessionId;
      this.notify('ページ翻訳が完了しました。');
    }
  }

  private countConnectedSegments(): number {
    let count = 0;

    for (const node of this.nodeStateMap.keys()) {
      if (node.isConnected) {
        count += 1;
      }
    }

    return count;
  }

  private detectPageLanguage(): string | null {
    const htmlLang = document.documentElement.lang.trim().toLowerCase();
    if (!htmlLang) {
      return null;
    }

    const normalized = htmlLang.split('-')[0];
    return normalized || null;
  }

  private async excludeCurrentHost(): Promise<void> {
    const host = window.location.hostname.trim().toLowerCase();
    if (!host) {
      return;
    }

    if (this.settings.excludedHosts.includes(host)) {
      this.notify('このサイトはすでに除外済みです。');
      return;
    }

    const nextSettings: PageTranslateSettings = {
      ...this.settings,
      excludedHosts: [...this.settings.excludedHosts, host]
    };

    await savePageTranslateSettings(nextSettings);
    this.settings = nextSettings;

    if (!this.showingOriginal) {
      this.toggleOriginal();
    }

    this.notify('このサイトをページ翻訳対象から除外しました。');
    this.close();
  }
}
