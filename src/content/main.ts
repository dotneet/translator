import { sendRuntimeMessage } from '../shared/runtime';
import { APP_GRADIENTS, APP_THEME } from '../shared/appTheme';
import { PageTranslateController } from './pageTranslate';
import type {
  CommandMode,
  PageTranslateCommandMessage,
  SelectionCommandMessage,
  TranslationResult
} from '../shared/types';

const SHOW_DELAY_MS = 120;
const QUICKBAR_ID = 'diipl-quickbar-root';
const TOAST_ID = 'diipl-toast-root';

let selectedText = '';
let selectedRect: DOMRect | null = null;
let showTimer: number | null = null;
let hideTimer: number | null = null;
let isTranslating = false;

const quickbar = createQuickbar();
const pageTranslateController = new PageTranslateController(showToast);

mountQuickbar();
registerSelectionListeners();
registerRuntimeListeners();

void pageTranslateController.initialize();

console.info('[diipl] content script loaded:', window.location.href);

function registerSelectionListeners(): void {
  document.addEventListener('mouseup', scheduleSelectionRefresh, true);
  document.addEventListener('keyup', onKeySelection, true);
  document.addEventListener('scroll', onViewportChanged, true);
  window.addEventListener('resize', onViewportChanged);

  document.addEventListener(
    'mousedown',
    (event) => {
      const targetNode = event.target;
      if (targetNode instanceof Node && quickbar.container.contains(targetNode)) {
        return;
      }
      scheduleHideQuickbar();
    },
    true
  );
}

function registerRuntimeListeners(): void {
  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (isSelectionCommandMessage(message)) {
      void executeSelectionCommand(message.payload.mode);
      return;
    }

    if (isPageTranslateCommandMessage(message)) {
      void pageTranslateController.handleAction(message.payload.action);
    }
  });
}

function isSelectionCommandMessage(value: unknown): value is SelectionCommandMessage {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return (value as { type?: unknown }).type === 'EXECUTE_SELECTION_COMMAND';
}

function isPageTranslateCommandMessage(
  value: unknown
): value is PageTranslateCommandMessage {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return (value as { type?: unknown }).type === 'EXECUTE_PAGE_TRANSLATE_COMMAND';
}

function onKeySelection(event: KeyboardEvent): void {
  const triggerKeys = new Set([
    'Shift',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown'
  ]);

  if (!triggerKeys.has(event.key)) {
    return;
  }

  scheduleSelectionRefresh();
}

function onViewportChanged(): void {
  if (!isQuickbarVisible()) {
    return;
  }

  hideQuickbar();
}

function scheduleSelectionRefresh(): void {
  if (showTimer) {
    window.clearTimeout(showTimer);
  }

  showTimer = window.setTimeout(() => {
    showTimer = null;
    refreshSelection();
  }, SHOW_DELAY_MS);
}

function refreshSelection(): void {
  if (!captureSelection()) {
    hideQuickbar();
    return;
  }

  showQuickbar();
}

function captureSelection(): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return false;
  }

  const text = selection.toString().trim();
  if (!text) {
    return false;
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return false;
  }

  selectedText = text;
  selectedRect = rect;
  return true;
}

function mountQuickbar(): void {
  if (document.getElementById(QUICKBAR_ID)) {
    return;
  }

  document.documentElement.appendChild(quickbar.container);
}

function createQuickbar(): {
  container: HTMLDivElement;
  translateButton: HTMLButtonElement;
  copyButton: HTMLButtonElement;
  panelButton: HTMLButtonElement;
} {
  const container = document.createElement('div');
  container.id = QUICKBAR_ID;
  container.dataset.diiplIgnore = 'true';
  container.setAttribute('translate', 'no');
  container.style.position = 'fixed';
  container.style.zIndex = '2147483647';
  container.style.display = 'flex';
  container.style.gap = '6px';
  container.style.padding = '7px';
  container.style.background = APP_GRADIENTS.quickbarBackground;
  container.style.border = '1px solid rgba(255, 255, 255, 0.34)';
  container.style.borderRadius = '999px';
  container.style.boxShadow = '0 14px 30px rgba(47, 61, 115, 0.34)';
  container.style.opacity = '0';
  container.style.pointerEvents = 'none';
  container.style.transition = 'opacity 120ms ease';

  const translateButton = createQuickbarButton('即翻訳');
  translateButton.addEventListener('click', () => {
    void handleTranslateClick('translate');
  });

  const copyButton = createQuickbarButton('コピー');
  copyButton.addEventListener('click', () => {
    void handleCopyClick();
  });

  const panelButton = createQuickbarButton('パネルで開く');
  panelButton.addEventListener('click', () => {
    void openSidePanel('translate');
  });

  [translateButton, copyButton, panelButton].forEach((button) => {
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });

    button.addEventListener('mouseenter', () => {
      if (hideTimer) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
    });
  });

  container.addEventListener('mouseleave', () => {
    scheduleHideQuickbar();
  });

  container.append(translateButton, copyButton, panelButton);

  return {
    container,
    translateButton,
    copyButton,
    panelButton
  };
}

function createQuickbarButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.style.border = '1px solid rgba(255, 255, 255, 0.24)';
  button.style.borderRadius = '999px';
  button.style.padding = '8px 12px';
  button.style.background = APP_GRADIENTS.quickbarButton;
  button.style.color = APP_THEME.cloud;
  button.style.fontSize = '12px';
  button.style.fontWeight = '700';
  button.style.boxShadow = 'inset 0 1px 0 rgba(255, 255, 255, 0.24)';
  button.style.cursor = 'pointer';
  button.style.minHeight = '44px';
  button.style.whiteSpace = 'nowrap';
  return button;
}

function showQuickbar(): void {
  if (!selectedRect) {
    return;
  }

  if (hideTimer) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }

  positionQuickbar();
  quickbar.container.style.opacity = '1';
  quickbar.container.style.pointerEvents = 'auto';
}

function hideQuickbar(): void {
  quickbar.container.style.opacity = '0';
  quickbar.container.style.pointerEvents = 'none';
}

function scheduleHideQuickbar(): void {
  if (hideTimer) {
    window.clearTimeout(hideTimer);
  }

  hideTimer = window.setTimeout(() => {
    hideTimer = null;
    hideQuickbar();
  }, 120);
}

function positionQuickbar(): void {
  if (!selectedRect) {
    return;
  }

  const containerWidth = quickbar.container.offsetWidth || 260;
  const containerHeight = quickbar.container.offsetHeight || 48;
  const centerX = selectedRect.left + selectedRect.width / 2;
  const desiredLeft = centerX - containerWidth / 2;
  const left = clamp(desiredLeft, 8, window.innerWidth - containerWidth - 8);
  const top =
    selectedRect.top - containerHeight - 10 < 8
      ? selectedRect.bottom + 10
      : selectedRect.top - containerHeight - 10;

  quickbar.container.style.left = `${Math.round(left)}px`;
  quickbar.container.style.top = `${Math.round(top)}px`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function isQuickbarVisible(): boolean {
  return quickbar.container.style.pointerEvents !== 'none';
}

async function handleTranslateClick(mode: CommandMode): Promise<void> {
  await executeSelectionCommand(mode);
}

async function executeSelectionCommand(mode: CommandMode): Promise<void> {
  if (isTranslating) {
    return;
  }

  const panelTab = 'translate';

  if (!captureSelection()) {
    showToast('翻訳したいテキストを選択してください。');
    await openSidePanel(panelTab);
    return;
  }

  const panelOpenPromise = openSidePanel(panelTab, {
    silent: true
  });

  isTranslating = true;
  quickbar.translateButton.textContent = '翻訳中...';

  const response = await sendRuntimeMessage<TranslationResult>({
    type: 'TRANSLATE_TEXT',
    payload: {
      text: selectedText,
      sourceUrl: window.location.href
    }
  });

  const openedEarly = await panelOpenPromise;

  isTranslating = false;
  quickbar.translateButton.textContent = '即翻訳';

  if (!response.ok) {
    showToast(`翻訳に失敗しました: ${response.error}`);
    return;
  }

  showToast('翻訳結果を更新しました。');
  if (!openedEarly) {
    await openSidePanel(panelTab);
  }
  hideQuickbar();
}

async function handleCopyClick(): Promise<void> {
  if (!selectedText && !captureSelection()) {
    showToast('コピーするテキストがありません。');
    return;
  }

  try {
    await copyToClipboard(selectedText);
    showToast('選択テキストをコピーしました。');
  } catch {
    showToast('コピーに失敗しました。');
  }
}

async function copyToClipboard(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  document.execCommand('copy');
  textarea.remove();
}

async function openSidePanel(
  panelTab: 'translate',
  options?: {
    silent?: boolean;
  }
): Promise<boolean> {
  const response = await sendRuntimeMessage<null>({
    type: 'OPEN_SIDE_PANEL',
    payload: {
      panelTab
    }
  });

  if (!response.ok) {
    if (!options?.silent) {
      const fallbackMessage = response.error.includes('user gesture')
        ? 'サイドパネルを開けませんでした。拡張アイコンから再度開いてください。'
        : `サイドパネルを開けませんでした: ${response.error}`;
      showToast(fallbackMessage);
    }
    return false;
  }

  return true;
}

function showToast(message: string): void {
  let toast = document.getElementById(TOAST_ID);
  if (!toast) {
    toast = document.createElement('div');
    toast.id = TOAST_ID;
    toast.dataset.diiplIgnore = 'true';
    toast.setAttribute('translate', 'no');
    toast.style.position = 'fixed';
    toast.style.bottom = '16px';
    toast.style.right = '16px';
    toast.style.zIndex = '2147483647';
    toast.style.background = 'rgba(47, 61, 115, 0.95)';
    toast.style.color = APP_THEME.cloud;
    toast.style.border = '1px solid rgba(249, 230, 54, 0.38)';
    toast.style.padding = '10px 14px';
    toast.style.borderRadius = '12px';
    toast.style.fontSize = '12px';
    toast.style.fontWeight = '600';
    toast.style.boxShadow = '0 10px 26px rgba(47, 61, 115, 0.35)';
    toast.style.opacity = '0';
    toast.style.pointerEvents = 'none';
    toast.style.transition = 'opacity 140ms ease';
    document.documentElement.appendChild(toast);
  }

  toast.textContent = message;
  toast.style.opacity = '1';

  window.setTimeout(() => {
    const target = document.getElementById(TOAST_ID);
    if (target) {
      target.style.opacity = '0';
    }
  }, 1500);
}
