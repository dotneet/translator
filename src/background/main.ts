import { setCurrentResult, setPanelTab } from '../shared/storage';
import { t } from '../shared/i18n';
import type {
  CommandMode,
  PageTranslateControlAction,
  PanelTab,
  RuntimeResponse,
  SelectionCommandMessage
} from '../shared/types';
import {
  handleRuntimeRequest,
  isRuntimeRequest
} from './runtimeRequestHandler';
import {
  getActiveTab,
  openSidePanel,
  setupActionClickBehavior
} from './sidePanelService';
import { sendPageTranslateCommand } from './tabCommandGateway';
import { translateAndPersist } from './translationOrchestrator';

const CONTEXT_MENU_TRANSLATE_SELECTION_ID = 'diipl.translate-selection';
const CONTEXT_MENU_TRANSLATE_PAGE_ID = 'diipl.translate-page';

chrome.runtime.onInstalled.addListener(() => {
  void setupContextMenu();
  void setupActionClickBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  console.info('[diipl] service worker started');
  void setupContextMenu();
  void setupActionClickBehavior();
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) {
    return;
  }

  void openSidePanel(tab.id, 'translate');
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (
    info.menuItemId === CONTEXT_MENU_TRANSLATE_SELECTION_ID &&
    info.selectionText
  ) {
    const selectionText = info.selectionText;
    const tabId = tab?.id;

    void (async () => {
      if (tabId !== undefined) {
        try {
          await openSidePanel(tabId, 'translate');
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          console.warn(
            '[diipl] failed to open side panel before selection translate:',
            message
          );
        }
      }

      const result = await translateAndPersist(selectionText, tab?.url);
      await setCurrentResult(result);
      await setPanelTab('translate');
    })().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[diipl] context menu selection handler error:', message);
    });

    return;
  }

  if (
    info.menuItemId === CONTEXT_MENU_TRANSLATE_PAGE_ID &&
    tab?.id !== undefined
  ) {
    const tabId = tab.id;
    void (async () => {
      try {
        await openSidePanel(tabId, 'translate');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
          '[diipl] failed to open side panel before page translate:',
          message
        );
      }
      const result = await sendPageTranslateCommand(tabId, 'start');
      if (!result.ok) {
        console.warn(
          '[diipl] failed to start page translation from context menu:',
          result.error ?? 'unknown error'
        );
      }
    })().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        '[diipl] context menu page translate handler error:',
        message
      );
    });
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'translate-selection') {
    void requestSelectionCommand('translate');
    return;
  }

  if (command === 'translate-page') {
    void requestPageTranslateCommand('start');
  }
});

chrome.runtime.onMessage.addListener((rawRequest, sender, sendResponse) => {
  if (!isRuntimeRequest(rawRequest)) {
    sendResponse({
      ok: false,
      error: t('runtime_error_invalid_request_payload')
    } satisfies RuntimeResponse<never>);
    return;
  }

  void handleRuntimeRequest(rawRequest, sender)
    .then((response) => {
      sendResponse(response);
    })
    .catch((error: unknown) => {
      const message =
        error instanceof Error
          ? error.message
          : t('runtime_error_unknown_runtime');
      sendResponse({
        ok: false,
        error: message
      } satisfies RuntimeResponse<never>);
    });

  return true;
});

async function setupContextMenu(): Promise<void> {
  await chrome.contextMenus.removeAll();

  chrome.contextMenus.create({
    id: CONTEXT_MENU_TRANSLATE_SELECTION_ID,
    title: t('context_menu_translate_selection'),
    contexts: ['selection']
  });

  chrome.contextMenus.create({
    id: CONTEXT_MENU_TRANSLATE_PAGE_ID,
    title: t('context_menu_translate_page'),
    contexts: ['page']
  });
}

async function requestSelectionCommand(mode: CommandMode): Promise<void> {
  const activeTab = await getActiveTab();
  if (!activeTab?.id) {
    return;
  }

  const message: SelectionCommandMessage = {
    type: 'EXECUTE_SELECTION_COMMAND',
    payload: {
      mode
    }
  };

  try {
    await chrome.tabs.sendMessage(activeTab.id, message);
  } catch {
    const fallbackPanelTab: PanelTab = 'translate';
    await setPanelTab(fallbackPanelTab);

    try {
      await openSidePanel(activeTab.id, fallbackPanelTab);
    } catch (error) {
      const messageText =
        error instanceof Error ? error.message : String(error);
      console.warn(
        '[diipl] failed to open side panel from command:',
        messageText
      );
    }
  }
}

async function requestPageTranslateCommand(
  action: PageTranslateControlAction
): Promise<void> {
  const activeTab = await getActiveTab();
  if (!activeTab?.id) {
    return;
  }

  const result = await sendPageTranslateCommand(activeTab.id, action);
  if (!result.ok) {
    console.warn(
      '[diipl] page translate command was not delivered:',
      result.error ?? 'unknown error'
    );
  }
}
