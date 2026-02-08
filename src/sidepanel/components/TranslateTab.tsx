import { getSourceLanguageOptions } from '../../shared/languages';
import { t } from '../../shared/i18n';
import type {
  PageTranslateControlAction,
  PageTranslateSettings,
  SourceLanguageCode,
  TranslationStyleProfile,
  TranslateProvider,
  TranslationResult,
  UiLocale
} from '../../shared/types';

interface TranslateTabProps {
  pageSettings: PageTranslateSettings | null;
  currentProvider: TranslateProvider;
  selectedPageModel: string;
  currentModelOptions: string[];
  isSavingPageSettings: boolean;
  isPageTranslating: boolean;
  inputSourceLanguage: SourceLanguageCode;
  sourceLanguageHint: string;
  translateInputText: string;
  inputStyleProfiles: TranslationStyleProfile[];
  selectedInputStyleId: string;
  isTranslatingInput: boolean;
  showResultTranslating: boolean;
  currentResult: TranslationResult | null;
  resultCardRef: React.RefObject<HTMLElement | null>;
  uiLocale: UiLocale;
  onPageProviderChange: (provider: TranslateProvider) => void;
  onPageModelChange: (model: string) => void;
  onPageTranslateControl: (action: PageTranslateControlAction) => void;
  onInputSourceLanguageChange: (sourceLanguage: SourceLanguageCode) => void;
  onTranslateInputTextChange: (text: string) => void;
  onInputStyleChange: (styleProfileId: string) => void;
  onTranslateFromInput: () => void;
  onCopyTranslatedText: () => void;
}

export function TranslateTab({
  pageSettings,
  currentProvider,
  selectedPageModel,
  currentModelOptions,
  isSavingPageSettings,
  isPageTranslating,
  inputSourceLanguage,
  sourceLanguageHint,
  translateInputText,
  inputStyleProfiles,
  selectedInputStyleId,
  isTranslatingInput,
  showResultTranslating,
  currentResult,
  resultCardRef,
  uiLocale,
  onPageProviderChange,
  onPageModelChange,
  onPageTranslateControl,
  onInputSourceLanguageChange,
  onTranslateInputTextChange,
  onInputStyleChange,
  onTranslateFromInput,
  onCopyTranslatedText
}: TranslateTabProps) {
  return (
    <section className="section-stack">
      <article className="panel-card compact-model-card">
        <div className="provider-model-row">
          <span className="compact-label">
            {t('sidepanel_compact_label_provider')}
          </span>
          <select
            className="compact-select"
            aria-label={t('sidepanel_provider_aria_label')}
            value={currentProvider}
            disabled={!pageSettings || isSavingPageSettings}
            onChange={(event) => {
              onPageProviderChange(event.target.value as TranslateProvider);
            }}
          >
            <option value="openai">{t('common_openai')}</option>
            <option value="anthropic">{t('common_anthropic')}</option>
            <option value="openrouter">{t('common_openrouter')}</option>
          </select>
          <span className="compact-label">
            {t('sidepanel_compact_label_model')}
          </span>
          <select
            className="compact-select"
            aria-label={t('sidepanel_model_aria_label')}
            value={selectedPageModel}
            disabled={!pageSettings || isSavingPageSettings}
            onChange={(event) => {
              onPageModelChange(event.target.value);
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
        <h2>{t('sidepanel_section_page_translate')}</h2>
        <p className="hint-text">{t('sidepanel_hint_page_translate')}</p>
        <div className="action-row">
          <button
            type="button"
            className="primary-button"
            disabled={isPageTranslating}
            onClick={() => {
              onPageTranslateControl('start');
            }}
          >
            {t('popup_action_translate_page')}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={isPageTranslating}
            onClick={() => {
              onPageTranslateControl('toggle-original');
            }}
          >
            {t('popup_action_toggle_original')}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={isPageTranslating}
            onClick={() => {
              onPageTranslateControl('retranslate');
            }}
          >
            {t('popup_action_retranslate')}
          </button>
        </div>
      </article>

      <article className="panel-card source-card">
        <h2>{t('sidepanel_section_input')}</h2>
        <p className="hint-text">{t('sidepanel_hint_input')}</p>
        <div className="input-source-row">
          <label className="input-source-label" htmlFor="input-source-language">
            {t('sidepanel_label_source_language')}
          </label>
          <select
            id="input-source-language"
            className="input-source-select"
            value={inputSourceLanguage}
            onChange={(event) => {
              onInputSourceLanguageChange(
                event.target.value as SourceLanguageCode
              );
            }}
          >
            {getSourceLanguageOptions(uiLocale).map((option) => (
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
            onTranslateInputTextChange(event.target.value);
          }}
          placeholder={t('sidepanel_input_placeholder')}
        />
      </article>

      <div className="middle-action-row">
        <label className="sr-only" htmlFor="input-translation-style">
          {t('sidepanel_label_translation_style')}
        </label>
        <select
          id="input-translation-style"
          className="middle-style-select"
          aria-label={t('sidepanel_translation_style_aria_label')}
          value={selectedInputStyleId}
          disabled={isTranslatingInput || inputStyleProfiles.length === 0}
          onChange={(event) => {
            onInputStyleChange(event.target.value);
          }}
        >
          {inputStyleProfiles.map((styleProfile) => (
            <option key={styleProfile.id} value={styleProfile.id}>
              {styleProfile.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={`bridge-translate-button${isTranslatingInput ? ' is-loading' : ''}`}
          disabled={isTranslatingInput}
          onClick={onTranslateFromInput}
        >
          <span className="bridge-button-icon" aria-hidden="true">
            ↳
          </span>
          <span>
            {isTranslatingInput
              ? t('sidepanel_action_translating')
              : t('sidepanel_action_translate')}
          </span>
        </button>
      </div>

      <article ref={resultCardRef} className="panel-card">
        <div className="card-header-row">
          <h2>{t('sidepanel_section_result')}</h2>
          <button
            type="button"
            className="ghost-button"
            onClick={onCopyTranslatedText}
          >
            {t('common_copy')}
          </button>
        </div>
        {showResultTranslating ? (
          <output className="result-translating" aria-live="polite">
            {t('sidepanel_status_translating')}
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
          <p className="hint-text">{t('sidepanel_result_placeholder')}</p>
        )}
      </article>
    </section>
  );
}
