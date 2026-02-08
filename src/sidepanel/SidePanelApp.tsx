import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveSourceLanguagePreference } from '../shared/languages';
import { copyTextToClipboard } from '../shared/clipboard';
import { getUiLocale, t } from '../shared/i18n';
import { getPageTranslateStatusText } from '../shared/pageTranslateStatusText';
import { getProviderLabel } from '../shared/providerLabel';
import { sendRuntimeMessage } from '../shared/runtime';
import type {
  AppState,
  LanguageCode,
  PageTranslateControlAction,
  PageTranslateSettings,
  PanelTab,
  SourceLanguageCode,
  TranslateProvider,
  TranslationResult
} from '../shared/types';
import { HistoryTab } from './components/HistoryTab';
import { TranslateTab } from './components/TranslateTab';
import { useInputResultSync } from './hooks/useInputResultSync';
import { useResultAutoScroll } from './hooks/useResultAutoScroll';
import { useStorageReload } from './hooks/useStorageReload';
import {
  buildNextSettingsForPageModel,
  buildNextSettingsForPageProvider,
  resolveProviderModelState
} from './utils/providerModel';
import { buildSourceLanguageHint } from './utils/sourceLanguageHint';

export const SidePanelApp = () => {
  const uiLocale = useMemo(() => getUiLocale(), []);
  const tabItems = useMemo<Array<{ key: PanelTab; label: string }>>(
    () => [
      { key: 'translate', label: t('sidepanel_tab_translate') },
      { key: 'history', label: t('sidepanel_tab_history') }
    ],
    []
  );
  const [state, setState] = useState<AppState | null>(null);
  const [activeTab, setActiveTab] = useState<PanelTab>('translate');
  const [translateInputText, setTranslateInputText] = useState('');
  const [inputSourceLanguage, setInputSourceLanguage] =
    useState<SourceLanguageCode>('auto');
  const [lastAutoSourceLanguage, setLastAutoSourceLanguage] =
    useState<LanguageCode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isTranslatingInput, setIsTranslatingInput] = useState(false);
  const [isPageTranslating, setIsPageTranslating] = useState(false);
  const [isSavingPageSettings, setIsSavingPageSettings] = useState(false);
  const [pageTranslateStatus, setPageTranslateStatus] = useState<string | null>(
    null
  );
  const [pageSettings, setPageSettings] =
    useState<PageTranslateSettings | null>(null);

  const currentResult = state?.currentResult ?? null;
  const pendingTranslation = state?.pendingTranslation ?? null;
  const history = state?.history ?? [];

  const { currentProvider, selectedPageModel, currentModelOptions } = useMemo(
    () => resolveProviderModelState(pageSettings),
    [pageSettings]
  );

  const showResultTranslating =
    Boolean(pendingTranslation) || isTranslatingInput;

  const sourceLanguageResolution = useMemo(
    () =>
      resolveSourceLanguagePreference(
        inputSourceLanguage,
        translateInputText,
        lastAutoSourceLanguage
      ),
    [inputSourceLanguage, translateInputText, lastAutoSourceLanguage]
  );

  const sourceLanguageHint = useMemo(
    () =>
      buildSourceLanguageHint(
        inputSourceLanguage,
        sourceLanguageResolution,
        uiLocale
      ),
    [inputSourceLanguage, sourceLanguageResolution, uiLocale]
  );

  const { resultCardRef, requestAutoScroll, cancelAutoScroll } =
    useResultAutoScroll({
      activeTab,
      currentResult,
      showResultTranslating
    });

  const loadState = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setLoading(true);
    }

    const [appStateResponse, pageSettingsResponse] = await Promise.all([
      sendRuntimeMessage<AppState>({
        type: 'GET_APP_STATE'
      }),
      sendRuntimeMessage<PageTranslateSettings>({
        type: 'GET_PAGE_TRANSLATE_SETTINGS'
      })
    ]);

    if (!appStateResponse.ok) {
      setError(appStateResponse.error);
      setLoading(false);
      return;
    }

    if (!pageSettingsResponse.ok) {
      setError(pageSettingsResponse.error);
      setLoading(false);
      return;
    }

    setState(appStateResponse.data);
    setPageSettings(pageSettingsResponse.data);
    setActiveTab(appStateResponse.data.panelTab);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadState(true);
  }, [loadState]);

  useStorageReload(loadState);

  useInputResultSync({
    pendingTranslation,
    currentResult,
    setTranslateInputText,
    requestAutoScroll
  });

  const savePageSettings = async (
    nextPageSettings: PageTranslateSettings,
    successMessage?: string
  ): Promise<boolean> => {
    setIsSavingPageSettings(true);

    const response = await sendRuntimeMessage<PageTranslateSettings>({
      type: 'SAVE_PAGE_TRANSLATE_SETTINGS',
      payload: {
        settings: nextPageSettings
      }
    });

    setIsSavingPageSettings(false);

    if (!response.ok) {
      setError(response.error);
      return false;
    }

    setPageSettings(response.data);
    setError(null);
    if (successMessage) {
      setPageTranslateStatus(successMessage);
    }
    return true;
  };

  const savePageModel = async (model: string): Promise<void> => {
    if (!pageSettings) {
      return;
    }

    const nextPageSettings = buildNextSettingsForPageModel(pageSettings, model);

    await savePageSettings(
      nextPageSettings,
      t('sidepanel_info_model_changed', [
        getProviderLabel(nextPageSettings.provider),
        model
      ])
    );
  };

  const savePageProvider = async (
    provider: TranslateProvider
  ): Promise<void> => {
    if (!pageSettings) {
      return;
    }

    const nextPageSettings = buildNextSettingsForPageProvider(
      pageSettings,
      provider
    );

    await savePageSettings(
      nextPageSettings,
      t('sidepanel_info_provider_changed', [
        getProviderLabel(nextPageSettings.provider)
      ])
    );
  };

  const saveInputStyle = async (styleProfileId: string): Promise<void> => {
    if (!pageSettings) {
      return;
    }

    if (pageSettings.sidepanelInputStyleId === styleProfileId) {
      return;
    }

    await savePageSettings({
      ...pageSettings,
      sidepanelInputStyleId: styleProfileId
    });
  };

  const onTabClick = async (tab: PanelTab): Promise<void> => {
    setActiveTab(tab);

    await sendRuntimeMessage<null>({
      type: 'SET_PANEL_TAB',
      payload: {
        panelTab: tab
      }
    });
  };

  const copyText = async (value: string): Promise<void> => {
    if (!value) {
      return;
    }

    try {
      await copyTextToClipboard(value);
    } catch {
      setError(t('sidepanel_error_copy_failed'));
    }
  };

  const selectHistory = async (entry: TranslationResult): Promise<void> => {
    await sendRuntimeMessage<TranslationResult>({
      type: 'SET_CURRENT_RESULT',
      payload: {
        id: entry.id
      }
    });

    setActiveTab('translate');
    await sendRuntimeMessage<null>({
      type: 'SET_PANEL_TAB',
      payload: {
        panelTab: 'translate'
      }
    });

    await loadState();
  };

  const clearAllHistory = async (): Promise<void> => {
    await sendRuntimeMessage<null>({
      type: 'CLEAR_HISTORY'
    });

    await loadState();
  };

  const translateFromInput = async (): Promise<void> => {
    const text = translateInputText.trim();
    if (!text) {
      setError(t('sidepanel_error_input_required'));
      return;
    }

    setIsTranslatingInput(true);
    requestAutoScroll(currentResult?.id ?? null);
    setError(null);

    const response = await sendRuntimeMessage<TranslationResult>({
      type: 'TRANSLATE_TEXT',
      payload: {
        text,
        sourceLanguage: sourceLanguageResolution.language ?? 'auto',
        styleProfileId: pageSettings?.sidepanelInputStyleId
      }
    });

    setIsTranslatingInput(false);

    if (!response.ok) {
      cancelAutoScroll();
      setError(response.error);
      return;
    }

    setError(null);
    setLastAutoSourceLanguage(response.data.sourceLanguage);
    setState((prev) =>
      prev
        ? {
            ...prev,
            currentResult: response.data
          }
        : prev
    );
  };

  const controlPageTranslate = async (
    action: PageTranslateControlAction
  ): Promise<void> => {
    const requestingStatus = getPageTranslateStatusText(action, 'requesting');
    if (requestingStatus) {
      setPageTranslateStatus(requestingStatus);
    }

    setIsPageTranslating(true);

    const response = await sendRuntimeMessage<null>({
      type: 'PAGE_TRANSLATE_CONTROL',
      payload: {
        action
      }
    });

    setIsPageTranslating(false);

    if (!response.ok) {
      setPageTranslateStatus(null);
      setError(response.error);
      return;
    }

    setError(null);
    const completedStatus = getPageTranslateStatusText(action, 'completed');
    if (completedStatus) {
      setPageTranslateStatus(completedStatus);
    }
  };

  if (loading) {
    return (
      <main className="panel-root">
        <p className="hint-text">{t('sidepanel_loading')}</p>
      </main>
    );
  }

  return (
    <main className="panel-root">
      <nav className="tab-nav" aria-label={t('sidepanel_nav_main_tabs')}>
        {tabItems.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={activeTab === tab.key ? 'tab active' : 'tab'}
            onClick={() => {
              void onTabClick(tab.key);
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {error && <p className="error-box">{error}</p>}
      {pageTranslateStatus && <p className="info-box">{pageTranslateStatus}</p>}

      {activeTab === 'translate' ? (
        <TranslateTab
          pageSettings={pageSettings}
          currentProvider={currentProvider}
          selectedPageModel={selectedPageModel}
          currentModelOptions={currentModelOptions}
          isSavingPageSettings={isSavingPageSettings}
          isPageTranslating={isPageTranslating}
          inputSourceLanguage={inputSourceLanguage}
          sourceLanguageHint={sourceLanguageHint}
          translateInputText={translateInputText}
          isTranslatingInput={isTranslatingInput}
          showResultTranslating={showResultTranslating}
          currentResult={currentResult}
          resultCardRef={resultCardRef}
          onPageProviderChange={(provider) => {
            void savePageProvider(provider);
          }}
          onPageModelChange={(model) => {
            void savePageModel(model);
          }}
          onPageTranslateControl={(action) => {
            void controlPageTranslate(action);
          }}
          onInputSourceLanguageChange={setInputSourceLanguage}
          onTranslateInputTextChange={setTranslateInputText}
          inputStyleProfiles={pageSettings?.translationStyleProfiles ?? []}
          selectedInputStyleId={pageSettings?.sidepanelInputStyleId ?? ''}
          onInputStyleChange={(styleProfileId) => {
            void saveInputStyle(styleProfileId);
          }}
          onTranslateFromInput={() => {
            void translateFromInput();
          }}
          onCopyTranslatedText={() => {
            void copyText(currentResult?.translatedText ?? '');
          }}
          uiLocale={uiLocale}
        />
      ) : null}

      {activeTab === 'history' ? (
        <HistoryTab
          history={history}
          onClearAllHistory={() => {
            void clearAllHistory();
          }}
          onSelectHistory={(entry) => {
            void selectHistory(entry);
          }}
          uiLocale={uiLocale}
        />
      ) : null}
    </main>
  );
};
