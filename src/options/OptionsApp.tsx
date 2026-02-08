import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PAGE_TRANSLATE_SETTINGS,
  DEFAULT_SETTINGS
} from '../shared/storage';
import {
  getModelOptionsByProvider,
  normalizeOpenRouterCustomModels,
  OPENROUTER_FIXED_MODEL_OPTIONS
} from '../shared/modelOptions';
import { TARGET_LANGUAGE_OPTIONS } from '../shared/languages';
import { sendRuntimeMessage } from '../shared/runtime';
import type {
  ExtensionSettings,
  OpenAIReasoningEffort,
  PageTranslateSettings,
  TargetLanguageCode,
  TranslateProvider
} from '../shared/types';

const OPENAI_REASONING_OPTIONS: Array<{
  value: OpenAIReasoningEffort;
  label: string;
}> = [
  { value: 'minimal', label: 'minimal' },
  { value: 'low', label: 'low' },
  { value: 'medium', label: 'medium' },
  { value: 'high', label: 'high' }
];

export const OptionsApp = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [excludedDomainsInput, setExcludedDomainsInput] = useState('');

  const [pageSettings, setPageSettings] = useState<PageTranslateSettings>(
    DEFAULT_PAGE_TRANSLATE_SETTINGS
  );
  const [autoTranslateLanguagesInput, setAutoTranslateLanguagesInput] =
    useState('');
  const [excludedHostsInput, setExcludedHostsInput] = useState('');
  const [openRouterCustomModelsInput, setOpenRouterCustomModelsInput] =
    useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentProvider = pageSettings.provider;
  const draftOpenRouterCustomModels = useMemo(
    () =>
      normalizeOpenRouterCustomModels(openRouterCustomModelsInput.split('\n')),
    [openRouterCustomModelsInput]
  );
  const currentProviderDefaults = useMemo(
    () =>
      getModelOptionsByProvider(currentProvider, {
        openRouterCustomModels: draftOpenRouterCustomModels
      }),
    [currentProvider, draftOpenRouterCustomModels]
  );
  const selectedModel =
    pageSettings.modelByProvider[currentProvider] ??
    currentProviderDefaults[0] ??
    '';

  const currentModelOptions = useMemo(() => {
    const defaults = currentProviderDefaults;
    if (!selectedModel) {
      return defaults;
    }

    return defaults.includes(selectedModel)
      ? defaults
      : [selectedModel, ...defaults];
  }, [currentProviderDefaults, selectedModel]);

  const loadSettings = useCallback(async (): Promise<void> => {
    setLoading(true);

    const [baseResponse, pageResponse] = await Promise.all([
      sendRuntimeMessage<ExtensionSettings>({
        type: 'GET_SETTINGS'
      }),
      sendRuntimeMessage<PageTranslateSettings>({
        type: 'GET_PAGE_TRANSLATE_SETTINGS'
      })
    ]);

    setLoading(false);

    if (!baseResponse.ok) {
      setError(baseResponse.error);
      return;
    }

    if (!pageResponse.ok) {
      setError(pageResponse.error);
      return;
    }

    setSettings(baseResponse.data);
    setExcludedDomainsInput(baseResponse.data.excludedDomains.join('\n'));

    setPageSettings(pageResponse.data);
    setAutoTranslateLanguagesInput(
      pageResponse.data.autoTranslateLanguages.join('\n')
    );
    setExcludedHostsInput(pageResponse.data.excludedHosts.join('\n'));
    setOpenRouterCustomModelsInput(
      pageResponse.data.openRouterCustomModels.join('\n')
    );

    setError(null);
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const save = async (): Promise<void> => {
    setSaving(true);

    const nextSettings: ExtensionSettings = {
      ...settings,
      excludedDomains: toNormalizedList(excludedDomainsInput)
    };

    const nextPageSettings: PageTranslateSettings = {
      ...pageSettings,
      autoTranslateLanguages: toNormalizedList(autoTranslateLanguagesInput),
      excludedHosts: toNormalizedList(excludedHostsInput),
      translationStylePrompt: pageSettings.translationStylePrompt.trim(),
      openRouterCustomModels: draftOpenRouterCustomModels,
      modelByProvider: {
        ...pageSettings.modelByProvider,
        [currentProvider]: selectedModel
      },
      apiKeys: {
        openai: pageSettings.apiKeys.openai.trim(),
        anthropic: pageSettings.apiKeys.anthropic.trim(),
        openrouter: pageSettings.apiKeys.openrouter.trim()
      }
    };

    const [baseResponse, pageResponse] = await Promise.all([
      sendRuntimeMessage<ExtensionSettings>({
        type: 'SAVE_SETTINGS',
        payload: {
          settings: nextSettings
        }
      }),
      sendRuntimeMessage<PageTranslateSettings>({
        type: 'SAVE_PAGE_TRANSLATE_SETTINGS',
        payload: {
          settings: nextPageSettings
        }
      })
    ]);

    setSaving(false);

    if (!baseResponse.ok) {
      setError(baseResponse.error);
      setNotice(null);
      return;
    }

    if (!pageResponse.ok) {
      setError(pageResponse.error);
      setNotice(null);
      return;
    }

    setSettings(baseResponse.data);
    setExcludedDomainsInput(baseResponse.data.excludedDomains.join('\n'));

    setPageSettings(pageResponse.data);
    setAutoTranslateLanguagesInput(
      pageResponse.data.autoTranslateLanguages.join('\n')
    );
    setExcludedHostsInput(pageResponse.data.excludedHosts.join('\n'));
    setOpenRouterCustomModelsInput(
      pageResponse.data.openRouterCustomModels.join('\n')
    );

    setError(null);
    setNotice('設定を保存しました。');

    window.setTimeout(() => {
      setNotice(null);
    }, 2000);
  };

  return (
    <main className="options-root">
      <header className="options-header">
        <h1>Wild Rabbit 設定</h1>
        <p>
          まず「翻訳エンジン（共通）」を決めると、選択翻訳・入力翻訳・ページ翻訳のすべてに同じ設定が適用されます。
        </p>
      </header>

      {loading ? (
        <p className="state-text">読み込み中...</p>
      ) : (
        <section className="settings-grid">
          <article className="setting-card primary-card">
            <h2>翻訳エンジン（全機能共通）</h2>
            <p className="section-lead">
              Provider / Model / API Key
              は、選択翻訳・入力翻訳・ページ翻訳すべてで共通利用されます。
            </p>

            <div className="two-column-grid">
              <div className="field-stack">
                <label className="setting-label" htmlFor="provider-select">
                  Provider
                </label>
                <select
                  id="provider-select"
                  className="setting-select"
                  value={currentProvider}
                  onChange={(event) => {
                    const nextProvider = event.target
                      .value as TranslateProvider;
                    const nextModelOptions = getModelOptionsByProvider(
                      nextProvider,
                      {
                        openRouterCustomModels: draftOpenRouterCustomModels
                      }
                    );
                    const nextModel =
                      pageSettings.modelByProvider[nextProvider] ??
                      nextModelOptions[0] ??
                      '';

                    setPageSettings((prev) => ({
                      ...prev,
                      provider: nextProvider,
                      modelByProvider: {
                        ...prev.modelByProvider,
                        [nextProvider]: nextModel
                      }
                    }));
                  }}
                >
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic</option>
                  <option value="openrouter">OpenRouter</option>
                </select>
              </div>

              <div className="field-stack">
                <label className="setting-label" htmlFor="model-select">
                  Model
                </label>
                <select
                  id="model-select"
                  className="setting-select"
                  value={selectedModel}
                  onChange={(event) => {
                    const nextModel = event.target.value;
                    setPageSettings((prev) => ({
                      ...prev,
                      modelByProvider: {
                        ...prev.modelByProvider,
                        [prev.provider]: nextModel
                      }
                    }));
                  }}
                >
                  {currentModelOptions.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-stack">
              <label className="setting-label" htmlFor="openai-api-key">
                OpenAI API Key
              </label>
              <input
                id="openai-api-key"
                className="setting-input"
                type="password"
                value={pageSettings.apiKeys.openai}
                onChange={(event) => {
                  const value = event.target.value;
                  setPageSettings((prev) => ({
                    ...prev,
                    apiKeys: {
                      ...prev.apiKeys,
                      openai: value
                    }
                  }));
                }}
                autoComplete="off"
                placeholder="sk-..."
              />
            </div>

            <div className="field-stack">
              <label className="setting-label" htmlFor="anthropic-api-key">
                Anthropic API Key
              </label>
              <input
                id="anthropic-api-key"
                className="setting-input"
                type="password"
                value={pageSettings.apiKeys.anthropic}
                onChange={(event) => {
                  const value = event.target.value;
                  setPageSettings((prev) => ({
                    ...prev,
                    apiKeys: {
                      ...prev.apiKeys,
                      anthropic: value
                    }
                  }));
                }}
                autoComplete="off"
                placeholder="sk-ant-..."
              />
            </div>

            <div className="field-stack">
              <label className="setting-label" htmlFor="openrouter-api-key">
                OpenRouter API Key
              </label>
              <input
                id="openrouter-api-key"
                className="setting-input"
                type="password"
                value={pageSettings.apiKeys.openrouter}
                onChange={(event) => {
                  const value = event.target.value;
                  setPageSettings((prev) => ({
                    ...prev,
                    apiKeys: {
                      ...prev.apiKeys,
                      openrouter: value
                    }
                  }));
                }}
                autoComplete="off"
                placeholder="sk-or-..."
              />
            </div>

            <div className="field-stack">
              <label
                className="setting-label"
                htmlFor="openrouter-fixed-models"
              >
                OpenRouter 固定モデル（常に選択可）
              </label>
              <textarea
                id="openrouter-fixed-models"
                className="setting-textarea fixed-model-textarea"
                value={OPENROUTER_FIXED_MODEL_OPTIONS.join('\n')}
                readOnly
              />
            </div>

            <div className="field-stack">
              <label
                className="setting-label"
                htmlFor="openrouter-custom-models"
              >
                OpenRouter 追加モデル（1行に1つ）
              </label>
              <textarea
                id="openrouter-custom-models"
                className="setting-textarea"
                value={openRouterCustomModelsInput}
                onChange={(event) => {
                  setOpenRouterCustomModelsInput(event.target.value);
                }}
                placeholder="meta-llama/llama-3.3-70b-instruct\nopenai/gpt-4.1"
              />
              <p className="hint-text">
                ここで追加したモデルは、固定モデルに加えて選択可能になります。
              </p>
            </div>

            <div className="field-stack">
              <label
                className="setting-label"
                htmlFor="openai-reasoning-effort"
              >
                OpenAI reasoning effort
              </label>
              <select
                id="openai-reasoning-effort"
                className="setting-select"
                value={pageSettings.openAIReasoningEffort}
                onChange={(event) => {
                  const nextEffort = event.target
                    .value as OpenAIReasoningEffort;
                  setPageSettings((prev) => ({
                    ...prev,
                    openAIReasoningEffort: nextEffort
                  }));
                }}
              >
                {OPENAI_REASONING_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="hint-text">
                OpenAI利用時のみ有効です。Anthropic / OpenRouter
                では無視されます。
              </p>
            </div>

            <div className="field-stack">
              <label
                className="setting-label"
                htmlFor="translation-style-prompt"
              >
                翻訳スタイル指定プロンプト（任意）
              </label>
              <textarea
                id="translation-style-prompt"
                className="setting-textarea"
                value={pageSettings.translationStylePrompt}
                onChange={(event) => {
                  const value = event.target.value;
                  setPageSettings((prev) => ({
                    ...prev,
                    translationStylePrompt: value
                  }));
                }}
                placeholder="例: 専門用語は原文を括弧付きで残し、全体は簡潔で読みやすい日本語にする"
              />
              <p className="hint-text">
                スタイル指定は全翻訳機能で共通適用されます。
              </p>
            </div>

            <p className="hint-text">
              APIキーは `chrome.storage.local`
              に保存されます。運用環境ではキー管理ポリシーに従ってください。
            </p>
          </article>

          <article className="setting-card">
            <h2>ページ翻訳の自動化</h2>
            <p className="section-lead">
              このセクションは自動ページ翻訳の挙動のみを制御します。手動ページ翻訳は常に実行できます。
            </p>

            <label className="setting-checkbox">
              <input
                type="checkbox"
                checked={pageSettings.enabled}
                onChange={(event) => {
                  setPageSettings((prev) => ({
                    ...prev,
                    enabled: event.target.checked
                  }));
                }}
              />
              ページを自動翻訳する
            </label>

            <div className="two-column-grid">
              <div className="field-stack">
                <label className="setting-label" htmlFor="page-target-language">
                  ページ翻訳先
                </label>
                <select
                  id="page-target-language"
                  className="setting-select"
                  value={pageSettings.defaultTargetLang}
                  onChange={(event) => {
                    const nextTargetLanguage = event.target
                      .value as TargetLanguageCode;
                    setPageSettings((prev) => ({
                      ...prev,
                      defaultTargetLang: nextTargetLanguage
                    }));
                  }}
                >
                  {TARGET_LANGUAGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-stack">
                <label className="setting-label" htmlFor="target-language">
                  選択翻訳先
                </label>
                <select
                  id="target-language"
                  className="setting-select"
                  value={settings.targetLanguage}
                  onChange={(event) => {
                    const nextTargetLanguage = event.target
                      .value as TargetLanguageCode;
                    setSettings((prev) => ({
                      ...prev,
                      targetLanguage: nextTargetLanguage
                    }));
                  }}
                >
                  {TARGET_LANGUAGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="setting-label" htmlFor="auto-languages">
              自動翻訳するページ言語（1行に1つ）
            </label>
            <textarea
              id="auto-languages"
              className="setting-textarea"
              value={autoTranslateLanguagesInput}
              onChange={(event) => {
                setAutoTranslateLanguagesInput(event.target.value);
              }}
              placeholder="en\nfr"
            />

            <label className="setting-label" htmlFor="excluded-hosts">
              自動翻訳しないサイト（1行に1つ）
            </label>
            <textarea
              id="excluded-hosts"
              className="setting-textarea"
              value={excludedHostsInput}
              onChange={(event) => {
                setExcludedHostsInput(event.target.value);
              }}
              placeholder="example.com\nintranet.local"
            />
          </article>

          <article className="setting-card">
            <h2>履歴と保存ポリシー</h2>

            <label className="setting-checkbox">
              <input
                type="checkbox"
                checked={settings.saveHistory}
                onChange={(event) => {
                  setSettings((prev) => ({
                    ...prev,
                    saveHistory: event.target.checked
                  }));
                }}
              />
              履歴をローカルに保存する
            </label>

            <label className="setting-label" htmlFor="excluded-domains">
              選択翻訳の履歴を保存しないドメイン（1行に1つ）
            </label>
            <textarea
              id="excluded-domains"
              className="setting-textarea"
              value={excludedDomainsInput}
              onChange={(event) => {
                setExcludedDomainsInput(event.target.value);
              }}
              placeholder="example.com\nintranet.local"
            />
            <p className="hint-text">
              一致またはサブドメイン一致で除外されます。
            </p>
          </article>

          <div className="action-row">
            <button
              type="button"
              className="primary-button"
              disabled={saving}
              onClick={() => {
                void save();
              }}
            >
              {saving ? '保存中...' : '設定を保存'}
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={() => {
                void loadSettings();
              }}
            >
              再読み込み
            </button>
          </div>

          {notice ? <p className="notice-text">{notice}</p> : null}
          {error ? <p className="error-text">{error}</p> : null}
        </section>
      )}
    </main>
  );
};

function toNormalizedList(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split('\n')
        .map((line) => line.trim().toLowerCase())
        .filter(Boolean)
    )
  );
}
