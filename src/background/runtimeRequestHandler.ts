import {
  clearHistory,
  DEFAULT_PAGE_TRANSLATE_SETTINGS,
  DEFAULT_SETTINGS,
  getCurrentResult,
  getHistory,
  getPageTranslateSettings,
  getPanelTab,
  getPendingTranslation,
  getSettings,
  savePageTranslateSettings,
  saveSettings,
  setCurrentResult,
  setPanelTab,
  setPendingTranslation
} from '../shared/storage';
import {
  getBrowserPreferredLanguages,
  normalizeSourceLanguageCode,
  resolveTargetLanguageCode
} from '../shared/languages';
import {
  sanitizeExtensionSettings,
  sanitizePageTranslateSettings
} from '../shared/settingsSanitizer';
import { t } from '../shared/i18n';
import type {
  AppState,
  PendingTranslation,
  RuntimeRequest,
  RuntimeResponse,
  TranslationResult
} from '../shared/types';
import { translateBatchWithProvider } from './providerTranslator';
import { getActiveTabId, openSidePanel } from './sidePanelService';
import { sendPageTranslateCommand } from './tabCommandGateway';
import { translateAndPersist } from './translationOrchestrator';

export function isRuntimeRequest(value: unknown): value is RuntimeRequest {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return typeof (value as { type?: unknown }).type === 'string';
}

export async function handleRuntimeRequest(
  request: RuntimeRequest,
  sender: chrome.runtime.MessageSender
): Promise<RuntimeResponse<unknown>> {
  switch (request.type) {
    case 'TRANSLATE_TEXT': {
      const text = request.payload.text.trim();
      if (!text) {
        return {
          ok: false,
          error: t('runtime_error_text_empty')
        };
      }

      const sourceUrl = request.payload.sourceUrl ?? sender.tab?.url;
      const sourceLanguage = normalizeSourceLanguageCode(
        request.payload.sourceLanguage,
        'auto'
      );
      const pendingTranslation: PendingTranslation = {
        id: crypto.randomUUID(),
        sourceText: text,
        sourceUrl,
        createdAt: Date.now()
      };

      await Promise.all([
        setPendingTranslation(pendingTranslation),
        setPanelTab('translate')
      ]);

      let result: TranslationResult;
      try {
        result = await translateAndPersist(
          text,
          sourceUrl,
          sourceLanguage,
          request.payload.styleProfileId
        );
      } finally {
        const currentPending = await getPendingTranslation();
        if (currentPending?.id === pendingTranslation.id) {
          await setPendingTranslation(null);
        }
      }

      return {
        ok: true,
        data: result
      };
    }

    case 'TRANSLATE_PAGE_SEGMENTS': {
      const texts = request.payload.texts
        .map((text) => text.trim())
        .filter(Boolean);

      if (texts.length === 0) {
        return {
          ok: true,
          data: {
            translations: []
          }
        };
      }

      const pageSettings = await getPageTranslateSettings();
      const resolvedTargetLanguage = resolveTargetLanguageCode(
        pageSettings.defaultTargetLang,
        getBrowserPreferredLanguages()
      );
      const translations = await translateBatchWithProvider({
        texts,
        settings: pageSettings,
        targetLanguage: resolvedTargetLanguage
      });

      return {
        ok: true,
        data: {
          translations
        }
      };
    }

    case 'OPEN_SIDE_PANEL': {
      const targetTabId =
        request.payload?.tabId ?? sender.tab?.id ?? (await getActiveTabId());
      const nextPanelTab = request.payload?.panelTab;

      if (targetTabId === undefined) {
        return {
          ok: false,
          error: t('runtime_error_target_tab_not_found')
        };
      }

      await openSidePanel(targetTabId, nextPanelTab);

      return {
        ok: true,
        data: null
      };
    }

    case 'PAGE_TRANSLATE_CONTROL': {
      const targetTabId =
        request.payload.tabId ?? sender.tab?.id ?? (await getActiveTabId());
      if (targetTabId === undefined) {
        return {
          ok: false,
          error: t('runtime_error_translate_target_tab_not_found')
        };
      }

      const result = await sendPageTranslateCommand(
        targetTabId,
        request.payload.action
      );
      if (!result.ok) {
        return {
          ok: false,
          error:
            result.error ?? t('runtime_error_page_translate_command_failed')
        };
      }

      return {
        ok: true,
        data: null
      };
    }

    case 'GET_APP_STATE': {
      const state = await getAppState();
      return {
        ok: true,
        data: state
      };
    }

    case 'GET_SETTINGS': {
      const settings = await getSettings();
      return {
        ok: true,
        data: settings
      };
    }

    case 'SAVE_SETTINGS': {
      const sanitized = sanitizeExtensionSettings(
        request.payload.settings,
        DEFAULT_SETTINGS
      );
      await saveSettings(sanitized);
      return {
        ok: true,
        data: sanitized
      };
    }

    case 'GET_PAGE_TRANSLATE_SETTINGS': {
      const settings = await getPageTranslateSettings();
      return {
        ok: true,
        data: settings
      };
    }

    case 'SAVE_PAGE_TRANSLATE_SETTINGS': {
      const sanitized = sanitizePageTranslateSettings(
        request.payload.settings,
        DEFAULT_PAGE_TRANSLATE_SETTINGS
      );
      await savePageTranslateSettings(sanitized);
      return {
        ok: true,
        data: sanitized
      };
    }

    case 'GET_HISTORY': {
      const history = await getHistory();
      return {
        ok: true,
        data: history
      };
    }

    case 'CLEAR_HISTORY': {
      await clearHistory();
      return {
        ok: true,
        data: null
      };
    }

    case 'SET_CURRENT_RESULT': {
      const history = await getHistory();
      const selected = history.find((item) => item.id === request.payload.id);

      if (!selected) {
        return {
          ok: false,
          error: t('runtime_error_selected_history_not_found')
        };
      }

      await setCurrentResult(selected);
      await setPanelTab('translate');

      return {
        ok: true,
        data: selected
      };
    }

    case 'SET_PANEL_TAB': {
      await setPanelTab(request.payload.panelTab);
      return {
        ok: true,
        data: null
      };
    }

    default:
      return {
        ok: false,
        error: t('runtime_error_unsupported_request')
      };
  }
}

async function getAppState(): Promise<AppState> {
  const [currentResult, pendingTranslation, history, settings, panelTab] =
    await Promise.all([
      getCurrentResult(),
      getPendingTranslation(),
      getHistory(),
      getSettings(),
      getPanelTab()
    ]);

  return {
    currentResult,
    pendingTranslation,
    history,
    settings,
    panelTab
  };
}
