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
import { getTargetLanguageOptions } from '../shared/languages';
import { getUiLocale, t } from '../shared/i18n';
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
  const uiLocale = useMemo(() => getUiLocale(), []);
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
  const targetLanguageOptions = useMemo(
    () => getTargetLanguageOptions(uiLocale),
    [uiLocale]
  );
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
    setNotice(t('options_notice_saved'));

    window.setTimeout(() => {
      setNotice(null);
    }, 2000);
  };

  return (
    <main className="options-root">
      <header className="options-header">
        <h1>{t('options_header_title')}</h1>
        <p>{t('options_header_intro')}</p>
      </header>

      {loading ? (
        <p className="state-text">{t('common_loading')}</p>
      ) : (
        <section className="settings-grid">
          <article className="setting-card primary-card">
            <h2>{t('options_section_engine')}</h2>
            <p className="section-lead">{t('options_section_engine_lead')}</p>

            <div className="two-column-grid">
              <div className="field-stack">
                <label className="setting-label" htmlFor="provider-select">
                  {t('options_label_provider')}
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
                  <option value="openai">{t('common_openai')}</option>
                  <option value="anthropic">{t('common_anthropic')}</option>
                  <option value="openrouter">{t('common_openrouter')}</option>
                </select>
              </div>

              <div className="field-stack">
                <label className="setting-label" htmlFor="model-select">
                  {t('options_label_model')}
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
                {t('options_label_openai_api_key')}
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
                {t('options_label_anthropic_api_key')}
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
                {t('options_label_openrouter_api_key')}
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
                {t('options_label_openrouter_fixed_models')}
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
                {t('options_label_openrouter_custom_models')}
              </label>
              <textarea
                id="openrouter-custom-models"
                className="setting-textarea"
                value={openRouterCustomModelsInput}
                onChange={(event) => {
                  setOpenRouterCustomModelsInput(event.target.value);
                }}
                placeholder={t('options_placeholder_openrouter_custom_models')}
              />
              <p className="hint-text">
                {t('options_hint_openrouter_custom_models')}
              </p>
            </div>

            <div className="field-stack">
              <label
                className="setting-label"
                htmlFor="openai-reasoning-effort"
              >
                {t('options_label_openai_reasoning_effort')}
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
                {t('options_hint_openai_reasoning_effort')}
              </p>
            </div>

            <div className="field-stack">
              <label
                className="setting-label"
                htmlFor="translation-style-prompt"
              >
                {t('options_label_translation_style_prompt')}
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
                placeholder={t('options_placeholder_translation_style_prompt')}
              />
              <p className="hint-text">
                {t('options_hint_translation_style_prompt')}
              </p>
            </div>

            <p className="hint-text">{t('options_hint_api_key_storage')}</p>
          </article>

          <article className="setting-card">
            <h2>{t('options_section_page_automation')}</h2>
            <p className="section-lead">
              {t('options_section_page_automation_lead')}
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
              {t('options_label_enable_auto_page_translate')}
            </label>

            <div className="two-column-grid">
              <div className="field-stack">
                <label className="setting-label" htmlFor="page-target-language">
                  {t('options_label_page_target_language')}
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
                  {targetLanguageOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-stack">
                <label className="setting-label" htmlFor="target-language">
                  {t('options_label_selection_target_language')}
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
                  {targetLanguageOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="setting-label" htmlFor="auto-languages">
              {t('options_label_auto_translate_languages')}
            </label>
            <textarea
              id="auto-languages"
              className="setting-textarea"
              value={autoTranslateLanguagesInput}
              onChange={(event) => {
                setAutoTranslateLanguagesInput(event.target.value);
              }}
              placeholder={t('options_placeholder_auto_translate_languages')}
            />

            <label className="setting-label" htmlFor="excluded-hosts">
              {t('options_label_excluded_hosts')}
            </label>
            <textarea
              id="excluded-hosts"
              className="setting-textarea"
              value={excludedHostsInput}
              onChange={(event) => {
                setExcludedHostsInput(event.target.value);
              }}
              placeholder={t('options_placeholder_excluded_hosts')}
            />
          </article>

          <article className="setting-card">
            <h2>{t('options_section_history_policy')}</h2>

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
              {t('options_label_save_history')}
            </label>

            <label className="setting-label" htmlFor="excluded-domains">
              {t('options_label_excluded_domains')}
            </label>
            <textarea
              id="excluded-domains"
              className="setting-textarea"
              value={excludedDomainsInput}
              onChange={(event) => {
                setExcludedDomainsInput(event.target.value);
              }}
              placeholder={t('options_placeholder_excluded_domains')}
            />
            <p className="hint-text">{t('options_hint_excluded_domains')}</p>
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
              {saving ? t('options_action_saving') : t('options_action_save')}
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={() => {
                void loadSettings();
              }}
            >
              {t('common_reload')}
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
