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
import { t } from '../shared/i18n';
import { sendRuntimeMessage } from '../shared/runtime';
import type {
  PageTranslateControlAction,
  PageTranslateSettings
} from '../shared/types';
import { PageTranslateBarView } from './page-translate/barView';
import { createTranslationCacheKey } from './page-translate/cacheKey';
import {
  collectTextNodes,
  countConnectedSegments,
  resolveObserveTarget,
  resolvePriority,
  type TranslationNodeState
} from './page-translate/nodeCollector';
import {
  TranslationQueue,
  type QueuePriority
} from './page-translate/translationQueue';
import { getNextRetryDelayMs } from './page-translate/retryPolicy';

const MAX_SEGMENTS_PER_BATCH = 40;
const MAX_BATCH_BYTES = 100 * 1024;
const MAX_CONCURRENCY = 2;
const MAX_RETRY_COUNT = 3;

export class PageTranslateController {
  private settings: PageTranslateSettings = DEFAULT_PAGE_TRANSLATE_SETTINGS;
  private isActive = false;
  private isPaused = false;
  private showingOriginal = false;
  private autoStartEvaluated = false;
  private sessionId = 0;

  private readonly retryCountById = new Map<string, number>();
  private readonly nodeStateMap = new Map<Text, TranslationNodeState>();
  private readonly translationCache = new Map<string, string>();

  private observer: MutationObserver | null = null;
  private workerCount = 0;
  private translatedSegments = 0;
  private statusDetail = '';
  private completionNotifiedSession = -1;

  private readonly encoder = new TextEncoder();
  private readonly queue = new TranslationQueue<Text, TranslationNodeState>({
    maxSegmentsPerBatch: MAX_SEGMENTS_PER_BATCH,
    maxBatchBytes: MAX_BATCH_BYTES,
    encodeByteLength: (text) => this.encoder.encode(text).byteLength,
    getNodeState: (node) => this.nodeStateMap.get(node),
    isConnected: (node) => node.isConnected
  });
  private readonly barView = new PageTranslateBarView({
    onAction: (action) => {
      void this.handleAction(action);
    },
    onExcludeHost: () => {
      void this.excludeCurrentHost();
    }
  });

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
      await this.start(
        'auto',
        t('content_auto_translated_for_language', [pageLang.toUpperCase()])
      );
    }
  }

  private async start(
    reason: 'manual' | 'auto',
    detailMessage?: string
  ): Promise<void> {
    if (!document.body) {
      this.notify(t('content_notify_no_translatable_content'));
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

    this.barView.ensure();
    this.startObserving();

    const collected = this.collectAndQueue(document.body, 'normal');
    if (collected === 0 && this.nodeStateMap.size === 0) {
      this.statusDetail = t('content_status_no_translatable_text');
      this.updateBar();
      return;
    }

    if (reason === 'manual' && !detailMessage) {
      this.statusDetail = t('content_status_started');
      this.notify(t('content_notify_started'));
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
    this.statusDetail = t('content_status_pausing');
    this.updateBar();
  }

  private resume(): void {
    if (!this.isActive) {
      return;
    }

    this.isPaused = false;
    this.statusDetail = t('content_status_resumed');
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
      ? t('content_status_switched_original')
      : t('content_status_switched_translated');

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
        this.queue.enqueue(node, resolvePriority(node));
      }
    }

    this.statusDetail = t('content_status_retranslate_started');
    this.notify(t('content_notify_retranslate_started'));
    this.updateBar();
    this.processQueue();
  }

  private close(): void {
    if (!this.isActive) {
      this.barView.remove();
      return;
    }

    this.isActive = false;
    this.isPaused = false;
    this.sessionId += 1;
    this.completionNotifiedSession = -1;

    this.stopObserving();
    this.clearQueues();
    this.workerCount = 0;

    this.barView.remove();
  }

  private clearQueues(): void {
    this.queue.clear();
  }

  private startObserving(): void {
    if (this.observer) {
      return;
    }

    const observeTarget = resolveObserveTarget();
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
          added += this.collectAndQueue(addedNode, 'normal', false);
        });
      });

      if (added > 0 && !this.showingOriginal) {
        this.statusDetail = t('content_status_new_text_detected', [added]);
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

  private collectAndQueue(
    root: Node,
    defaultPriority: QueuePriority,
    shouldUpdateBar = true
  ): number {
    const collected = collectTextNodes({
      root,
      defaultPriority,
      nodeStateMap: this.nodeStateMap,
      enqueueNode: (node, priority) => {
        this.queue.enqueue(node, priority);
      },
      onTranslatedStateReset: () => {
        this.translatedSegments = Math.max(0, this.translatedSegments - 1);
      }
    });

    if (shouldUpdateBar) {
      this.updateBar();
    }

    return collected;
  }

  private processQueue(): void {
    if (!this.isActive || this.isPaused || this.showingOriginal) {
      this.updateBar();
      return;
    }

    while (this.workerCount < MAX_CONCURRENCY) {
      const batch = this.queue.dequeueBatch();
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
      .filter((value): value is { node: Text; state: TranslationNodeState } =>
        Boolean(value.state)
      );

    if (states.length === 0) {
      batch.forEach((node) => {
        this.queue.complete(node);
      });
      return;
    }

    try {
      const translated = await this.translateBatch(
        states.map((value) => value.state.originalText)
      );

      if (sessionId !== this.sessionId) {
        states.forEach(({ node }) => {
          this.queue.complete(node);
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

        this.queue.complete(node);
      });

      this.statusDetail = '';
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : t('content_error_translation_failed');
      states.forEach(({ node, state }) => {
        this.queue.complete(node);

        const retryCount = this.retryCountById.get(state.id) ?? 0;
        const retryDelayMs = getNextRetryDelayMs(retryCount, MAX_RETRY_COUNT);
        if (retryDelayMs !== null) {
          this.retryCountById.set(state.id, retryCount + 1);
          window.setTimeout(() => {
            if (!this.isActive || this.isPaused || this.showingOriginal) {
              return;
            }
            this.queue.enqueue(node, 'high');
            this.processQueue();
          }, retryDelayMs);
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
      const cacheKey = createTranslationCacheKey({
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
        const translated =
          response.data.translations[uncachedIndex]?.trim() || original;
        translatedTexts[index] = translated;

        const sourceLanguage = detectLanguageCodeFromText(original);
        const cacheKey = createTranslationCacheKey({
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
      const cacheKey = createTranslationCacheKey({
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

  private updateBar(): void {
    const totalSegments = countConnectedSegments(this.nodeStateMap);

    this.barView.update({
      isActive: this.isActive,
      isPaused: this.isPaused,
      showingOriginal: this.showingOriginal,
      statusDetail: this.statusDetail,
      translatedSegments: this.translatedSegments,
      totalSegments,
      pendingSegments: this.queue.pendingCount,
      processingSegments: this.queue.processingCount,
      workerCount: this.workerCount,
      sourceLanguageLabel: this.detectPageLanguage()?.toUpperCase() ?? 'AUTO',
      targetLanguageLabel: this.getTargetLanguageLabel(),
      settings: this.settings
    });

    const hasActiveWork = this.queue.hasActiveWork || this.workerCount > 0;
    if (
      this.isActive &&
      !this.isPaused &&
      !hasActiveWork &&
      totalSegments > 0 &&
      this.completionNotifiedSession !== this.sessionId
    ) {
      this.completionNotifiedSession = this.sessionId;
      this.notify(t('content_notify_completed'));
    }
  }

  private detectPageLanguage(): string | null {
    const htmlLang = document.documentElement.lang.trim().toLowerCase();
    if (!htmlLang) {
      return null;
    }

    const normalized = htmlLang.split('-')[0];
    return normalized || null;
  }

  private getTargetLanguageLabel(): string {
    const resolvedTargetLanguage = resolveTargetLanguageCode(
      this.settings.defaultTargetLang,
      getBrowserPreferredLanguages()
    );

    if (this.settings.defaultTargetLang === 'auto') {
      return `AUTO(${resolvedTargetLanguage.toUpperCase()})`;
    }

    return resolvedTargetLanguage.toUpperCase();
  }

  private async excludeCurrentHost(): Promise<void> {
    const host = window.location.hostname.trim().toLowerCase();
    if (!host) {
      return;
    }

    if (this.settings.excludedHosts.includes(host)) {
      this.notify(t('content_notify_host_already_excluded'));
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

    this.notify(t('content_notify_host_excluded'));
    this.close();
  }
}
