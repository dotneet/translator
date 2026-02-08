import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getLanguageDisplayLabel,
  resolveSourceLanguagePreference,
  SOURCE_LANGUAGE_OPTIONS
} from '../shared/languages';
import { copyTextToClipboard } from '../shared/clipboard';
import { getModelOptionsByProvider } from '../shared/modelOptions';
import { getPageTranslateStatusText } from '../shared/pageTranslateStatusText';
import { getProviderLabel } from '../shared/providerLabel';
import { sendRuntimeMessage } from '../shared/runtime';
import type {
  AppState,
  LanguageCode,
  PageTranslateSettings,
  PageTranslateControlAction,
  PanelTab,
  SourceLanguageCode,
  TranslateProvider,
  TranslationResult
} from '../shared/types';

const TAB_ITEMS: Array<{ key: PanelTab; label: string }> = [
  { key: 'translate', label: '翻訳' },
  { key: 'history', label: '履歴' }
];

const STORAGE_KEYS_TO_WATCH = new Set([
  'diipl.currentResult',
  'diipl.pendingTranslation',
  'diipl.history',
  'diipl.panelTab',
  'diipl.settings',
  'diipl.pageTranslateSettings'
]);

const AUTO_SCROLL_RECENT_RESULT_WINDOW_MS = 60 * 1000;

export const SidePanelApp = () => {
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
  const resultCardRef = useRef<HTMLElement | null>(null);
  const shouldAutoScrollToResultRef = useRef(false);
  const resultIdBeforeAutoScrollRef = useRef<string | null>(null);
  const lastAutoScrolledResultIdRef = useRef<string | null>(null);

  const currentResult = state?.currentResult ?? null;
  const pendingTranslation = state?.pendingTranslation ?? null;
  const history = state?.history ?? [];
  const currentProvider = pageSettings?.provider ?? 'openai';
  const currentModelDefaults = useMemo(
    () =>
      getModelOptionsByProvider(currentProvider, {
        openRouterCustomModels: pageSettings?.openRouterCustomModels ?? []
      }),
    [currentProvider, pageSettings?.openRouterCustomModels]
  );
  const selectedPageModel =
    pageSettings?.modelByProvider[currentProvider] ??
    currentModelDefaults[0] ??
    '';
  const currentModelOptions = useMemo(() => {
    if (!selectedPageModel) {
      return currentModelDefaults;
    }

    return currentModelDefaults.includes(selectedPageModel)
      ? currentModelDefaults
      : [selectedPageModel, ...currentModelDefaults];
  }, [currentModelDefaults, selectedPageModel]);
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
  const sourceLanguageHint = useMemo(() => {
    if (inputSourceLanguage !== 'auto') {
      return `入力言語を ${getLanguageDisplayLabel(inputSourceLanguage)} に固定します。`;
    }

    if (
      sourceLanguageResolution.reason === 'detected' &&
      sourceLanguageResolution.language
    ) {
      return `自動判定: ${getLanguageDisplayLabel(sourceLanguageResolution.language)} として翻訳します。`;
    }

    if (
      sourceLanguageResolution.reason === 'fallback-previous' &&
      sourceLanguageResolution.language
    ) {
      return `自動判定が不確実なため、前回の ${getLanguageDisplayLabel(sourceLanguageResolution.language)} を優先します。`;
    }

    return '短文などで判定が難しい場合は、翻訳モデルに言語判定を委譲します。';
  }, [inputSourceLanguage, sourceLanguageResolution]);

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

  useEffect(() => {
    const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] =
      (changes, areaName) => {
        if (areaName !== 'local') {
          return;
        }

        const hasRelevantChange = Object.keys(changes).some((key) =>
          STORAGE_KEYS_TO_WATCH.has(key)
        );

        if (hasRelevantChange) {
          void loadState();
        }
      };

    chrome.storage.onChanged.addListener(listener);

    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }, [loadState]);

  useEffect(() => {
    if (!pendingTranslation) {
      return;
    }
    shouldAutoScrollToResultRef.current = true;
    resultIdBeforeAutoScrollRef.current = currentResult?.id ?? null;
    setTranslateInputText(pendingTranslation.sourceText);
  }, [pendingTranslation, currentResult?.id]);

  useEffect(() => {
    if (!currentResult || pendingTranslation) {
      return;
    }
    setTranslateInputText(currentResult.sourceText);
  }, [currentResult, pendingTranslation]);

  useEffect(() => {
    if (activeTab !== 'translate') {
      return;
    }

    if (
      showResultTranslating ||
      !currentResult ||
      !currentResult.translatedText.trim()
    ) {
      return;
    }

    if (!shouldAutoScrollToResultRef.current) {
      const isRecentResult =
        Date.now() - currentResult.createdAt <=
        AUTO_SCROLL_RECENT_RESULT_WINDOW_MS;
      if (!isRecentResult) {
        return;
      }
    }

    if (lastAutoScrolledResultIdRef.current === currentResult.id) {
      return;
    }

    if (
      shouldAutoScrollToResultRef.current &&
      currentResult.id === resultIdBeforeAutoScrollRef.current
    ) {
      return;
    }

    const target = resultCardRef.current;
    if (!target) {
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.requestAnimationFrame(() => {
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
        inline: 'nearest'
      });
    });

    shouldAutoScrollToResultRef.current = false;
    resultIdBeforeAutoScrollRef.current = currentResult.id;
    lastAutoScrolledResultIdRef.current = currentResult.id;
  }, [activeTab, currentResult, showResultTranslating]);

  const savePageSettings = async (
    nextPageSettings: PageTranslateSettings,
    successMessage: string
  ): Promise<void> => {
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
      return;
    }

    setPageSettings(response.data);
    setError(null);
    setPageTranslateStatus(successMessage);
  };

  const savePageModel = async (model: string): Promise<void> => {
    if (!pageSettings) {
      return;
    }

    const nextPageSettings: PageTranslateSettings = {
      ...pageSettings,
      modelByProvider: {
        ...pageSettings.modelByProvider,
        [pageSettings.provider]: model
      }
    };

    await savePageSettings(
      nextPageSettings,
      `${getProviderLabel(nextPageSettings.provider)} のモデルを ${model} に変更しました。次回翻訳から反映されます。`
    );
  };

  const savePageProvider = async (
    provider: TranslateProvider
  ): Promise<void> => {
    if (!pageSettings) {
      return;
    }

    const nextProvider: TranslateProvider =
      provider === 'anthropic' || provider === 'openrouter'
        ? provider
        : 'openai';
    const nextProviderModelOptions = getModelOptionsByProvider(nextProvider, {
      openRouterCustomModels: pageSettings.openRouterCustomModels
    });
    const nextModel =
      pageSettings.modelByProvider[nextProvider] ??
      nextProviderModelOptions[0] ??
      '';

    const nextPageSettings: PageTranslateSettings = {
      ...pageSettings,
      provider: nextProvider,
      modelByProvider: {
        ...pageSettings.modelByProvider,
        [nextProvider]: nextModel
      }
    };

    await savePageSettings(
      nextPageSettings,
      `Provider を ${getProviderLabel(nextProvider)} に変更しました。次回翻訳から反映されます。`
    );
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
      setError('コピーに失敗しました。');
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
      setError('入力テキストを入力してください。');
      return;
    }

    setIsTranslatingInput(true);
    shouldAutoScrollToResultRef.current = true;
    resultIdBeforeAutoScrollRef.current = currentResult?.id ?? null;
    setError(null);

    const response = await sendRuntimeMessage<TranslationResult>({
      type: 'TRANSLATE_TEXT',
      payload: {
        text,
        sourceLanguage: sourceLanguageResolution.language ?? 'auto'
      }
    });

    setIsTranslatingInput(false);

    if (!response.ok) {
      shouldAutoScrollToResultRef.current = false;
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
        <p className="hint-text">読み込み中...</p>
      </main>
    );
  }

  return (
    <main className="panel-root">
      <nav className="tab-nav" aria-label="main tabs">
        {TAB_ITEMS.map((tab) => (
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
        <section className="section-stack">
          <article className="panel-card compact-model-card">
            <div className="provider-model-row">
              <span className="compact-label">Provider</span>
              <select
                className="compact-select"
                aria-label="provider"
                value={currentProvider}
                disabled={!pageSettings || isSavingPageSettings}
                onChange={(event) => {
                  void savePageProvider(
                    event.target.value as TranslateProvider
                  );
                }}
              >
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="openrouter">OpenRouter</option>
              </select>
              <span className="compact-label">Model</span>
              <select
                className="compact-select"
                aria-label="model"
                value={selectedPageModel}
                disabled={!pageSettings || isSavingPageSettings}
                onChange={(event) => {
                  void savePageModel(event.target.value);
                }}
              >
                {currentModelOptions.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>
          </article>

          <article className="panel-card">
            <h2>ページ翻訳</h2>
            <p className="hint-text">
              現在のタブを全体翻訳します。進捗はページ上部の翻訳バーに表示されます。
            </p>
            <div className="action-row">
              <button
                type="button"
                className="primary-button"
                disabled={isPageTranslating}
                onClick={() => {
                  void controlPageTranslate('start');
                }}
              >
                このページを翻訳
              </button>
              <button
                type="button"
                className="ghost-button"
                disabled={isPageTranslating}
                onClick={() => {
                  void controlPageTranslate('toggle-original');
                }}
              >
                原文/翻訳を切替
              </button>
              <button
                type="button"
                className="ghost-button"
                disabled={isPageTranslating}
                onClick={() => {
                  void controlPageTranslate('retranslate');
                }}
              >
                再翻訳
              </button>
            </div>
          </article>

          <article className="panel-card source-card">
            <h2>入力</h2>
            <p className="hint-text">
              ここを編集して、いつでも翻訳を実行できます。
            </p>
            <div className="input-source-row">
              <label
                className="input-source-label"
                htmlFor="input-source-language"
              >
                翻訳元言語
              </label>
              <select
                id="input-source-language"
                className="input-source-select"
                value={inputSourceLanguage}
                onChange={(event) => {
                  setInputSourceLanguage(
                    event.target.value as SourceLanguageCode
                  );
                }}
              >
                {SOURCE_LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="input-source-hint">{sourceLanguageHint}</p>
            <textarea
              className="translate-input"
              value={translateInputText}
              onChange={(event) => {
                setTranslateInputText(event.target.value);
              }}
              placeholder="翻訳したいテキストを入力"
            />
          </article>

          <div className="middle-action-row">
            <button
              type="button"
              className={`bridge-translate-button${isTranslatingInput ? ' is-loading' : ''}`}
              disabled={isTranslatingInput}
              onClick={() => {
                void translateFromInput();
              }}
            >
              <span className="bridge-button-icon" aria-hidden="true">
                ↳
              </span>
              <span>{isTranslatingInput ? '翻訳中...' : '翻訳'}</span>
            </button>
          </div>

          <article
            ref={(element) => {
              resultCardRef.current = element;
            }}
            className="panel-card"
          >
            <div className="card-header-row">
              <h2>翻訳結果</h2>
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  void copyText(currentResult?.translatedText ?? '');
                }}
              >
                コピー
              </button>
            </div>
            {showResultTranslating ? (
              <output className="result-translating" aria-live="polite">
                翻訳中
                <span className="loading-dots" aria-hidden="true">
                  <span>.</span>
                  <span>.</span>
                  <span>.</span>
                </span>
              </output>
            ) : currentResult ? (
              <>
                <p className="language-pair">
                  {currentResult.sourceLanguage.toUpperCase()} →{' '}
                  {currentResult.targetLanguage.toUpperCase()}
                </p>
                <p className="source-text">{currentResult.translatedText}</p>
              </>
            ) : (
              <p className="hint-text">翻訳結果はここに表示されます。</p>
            )}
          </article>
        </section>
      ) : null}

      {activeTab === 'history' ? (
        <section className="section-stack">
          <article className="panel-card">
            <div className="card-header-row">
              <h2>履歴</h2>
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  void clearAllHistory();
                }}
                disabled={history.length === 0}
              >
                履歴をクリア
              </button>
            </div>

            {history.length === 0 ? (
              <p className="hint-text">履歴はまだありません。</p>
            ) : (
              <ul className="history-list">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className="history-item"
                      onClick={() => {
                        void selectHistory(entry);
                      }}
                    >
                      <span className="history-time">
                        {new Date(entry.createdAt).toLocaleString('ja-JP')}
                      </span>
                      <span className="history-text">{entry.sourceText}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </section>
      ) : null}
    </main>
  );
};
