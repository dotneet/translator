import { sendRuntimeMessage } from '../shared/runtime';
import { t } from '../shared/i18n';
import { PageTranslateController } from './pageTranslate';
import { ToastView } from './ui/toast';
import type {
  CommandMode,
  PageTranslateCommandMessage,
  SelectionCommandMessage,
  TranslationResult
} from '../shared/types';

let selectedText = '';
let isTranslating = false;

const toastView = new ToastView();
const pageTranslateController = new PageTranslateController((message) => {
  toastView.show(message);
});

registerRuntimeListeners();

void pageTranslateController.initialize();

console.info('[diipl] content script loaded:', window.location.href);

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

function captureSelection(): boolean {
  selectedText = '';

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return false;
  }

  const text = selection.toString().trim();
  if (!text) {
    return false;
  }

  selectedText = text;
  return true;
}

async function executeSelectionCommand(mode: CommandMode): Promise<void> {
  if (mode !== 'translate') {
    return;
  }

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

  const response = await sendRuntimeMessage<TranslationResult>({
    type: 'TRANSLATE_TEXT',
    payload: {
      text: selectedText,
      sourceUrl: window.location.href
    }
  });

  const openedEarly = await panelOpenPromise;

  isTranslating = false;

  if (!response.ok) {
    toastView.show(t('content_toast_translate_failed', [response.error]));
    return;
  }

  toastView.show(t('content_toast_translation_updated'));
  if (!openedEarly) {
    await openSidePanel(panelTab);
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
