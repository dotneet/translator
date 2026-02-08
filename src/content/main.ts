import { sendRuntimeMessage } from '../shared/runtime';
import { t } from '../shared/i18n';
import { PageTranslateController } from './pageTranslate';
import { createQuickbar } from './ui/quickbar';
import { ToastView } from './ui/toast';
import { copyContentText } from './utils/clipboard';
import type {
  CommandMode,
  PageTranslateCommandMessage,
  SelectionCommandMessage,
  TranslationResult
} from '../shared/types';

const SHOW_DELAY_MS = 120;

let selectedText = '';
let selectedRect: DOMRect | null = null;
let showTimer: number | null = null;
let hideTimer: number | null = null;
let isTranslating = false;

const toastView = new ToastView();
const quickbar = createQuickbar({
  onTranslateClick: () => {
    void handleTranslateClick('translate');
  },
  onCopyClick: () => {
    void handleCopyClick();
  },
  onOpenPanelClick: () => {
    void openSidePanel('translate');
  }
});
const pageTranslateController = new PageTranslateController((message) => {
  toastView.show(message);
});

quickbar.mount();
registerQuickbarHoverListeners();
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
      if (targetNode instanceof Node && quickbar.contains(targetNode)) {
        return;
      }
      scheduleHideQuickbar();
    },
    true
  );
}

function registerQuickbarHoverListeners(): void {
  [quickbar.translateButton, quickbar.copyButton, quickbar.panelButton].forEach(
    (button) => {
      button.addEventListener('mouseenter', () => {
        if (hideTimer) {
          window.clearTimeout(hideTimer);
          hideTimer = null;
        }
      });
    }
  );

  quickbar.container.addEventListener('mouseleave', () => {
    scheduleHideQuickbar();
  });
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

function isSelectionCommandMessage(
  value: unknown
): value is SelectionCommandMessage {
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

  return (
    (value as { type?: unknown }).type === 'EXECUTE_PAGE_TRANSLATE_COMMAND'
  );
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
  if (!quickbar.isVisible()) {
    return;
  }

  quickbar.hide();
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
    quickbar.hide();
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

function showQuickbar(): void {
  if (!selectedRect) {
    return;
  }

  if (hideTimer) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }

  quickbar.show(selectedRect);
}

function scheduleHideQuickbar(): void {
  if (hideTimer) {
    window.clearTimeout(hideTimer);
  }

  hideTimer = window.setTimeout(() => {
    hideTimer = null;
    quickbar.hide();
  }, 120);
}

async function handleTranslateClick(mode: CommandMode): Promise<void> {
  await executeSelectionCommand(mode);
}

async function executeSelectionCommand(_mode: CommandMode): Promise<void> {
  if (isTranslating) {
    return;
  }

  const panelTab = 'translate';

  if (!captureSelection()) {
    toastView.show(t('content_toast_select_text'));
    await openSidePanel(panelTab);
    return;
  }

  const panelOpenPromise = openSidePanel(panelTab, {
    silent: true
  });

  isTranslating = true;
  quickbar.translateButton.textContent = t('common_translating');

  const response = await sendRuntimeMessage<TranslationResult>({
    type: 'TRANSLATE_TEXT',
    payload: {
      text: selectedText,
      sourceUrl: window.location.href
    }
  });

  const openedEarly = await panelOpenPromise;

  isTranslating = false;
  quickbar.translateButton.textContent = t('quickbar_action_translate_now');

  if (!response.ok) {
    toastView.show(t('content_toast_translate_failed', [response.error]));
    return;
  }

  toastView.show(t('content_toast_translation_updated'));
  if (!openedEarly) {
    await openSidePanel(panelTab);
  }
  quickbar.hide();
}

async function handleCopyClick(): Promise<void> {
  if (!selectedText && !captureSelection()) {
    toastView.show(t('content_toast_no_text_to_copy'));
    return;
  }

  try {
    await copyContentText(selectedText);
    toastView.show(t('content_toast_selected_text_copied'));
  } catch {
    toastView.show(t('content_toast_copy_failed'));
  }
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
        ? t('content_toast_open_panel_user_gesture')
        : t('content_toast_open_panel_with_error', [response.error]);
      toastView.show(fallbackMessage);
    }
    return false;
  }

  return true;
}
