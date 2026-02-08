import { SOURCE_LANGUAGE_OPTIONS } from '../../shared/languages';
import type {
  PageTranslateControlAction,
  PageTranslateSettings,
  SourceLanguageCode,
  TranslateProvider,
  TranslationResult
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
  isTranslatingInput: boolean;
  showResultTranslating: boolean;
  currentResult: TranslationResult | null;
  resultCardRef: React.RefObject<HTMLElement | null>;
  onPageProviderChange: (provider: TranslateProvider) => void;
  onPageModelChange: (model: string) => void;
  onPageTranslateControl: (action: PageTranslateControlAction) => void;
  onInputSourceLanguageChange: (sourceLanguage: SourceLanguageCode) => void;
  onTranslateInputTextChange: (text: string) => void;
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
  isTranslatingInput,
  showResultTranslating,
  currentResult,
  resultCardRef,
  onPageProviderChange,
  onPageModelChange,
  onPageTranslateControl,
  onInputSourceLanguageChange,
  onTranslateInputTextChange,
  onTranslateFromInput,
  onCopyTranslatedText
}: TranslateTabProps) {
  return (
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
              onPageProviderChange(event.target.value as TranslateProvider);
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
              onPageTranslateControl('start');
            }}
          >
            このページを翻訳
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={isPageTranslating}
            onClick={() => {
              onPageTranslateControl('toggle-original');
            }}
          >
            原文/翻訳を切替
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={isPageTranslating}
            onClick={() => {
              onPageTranslateControl('retranslate');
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
          <label className="input-source-label" htmlFor="input-source-language">
            翻訳元言語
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
            onTranslateInputTextChange(event.target.value);
          }}
          placeholder="翻訳したいテキストを入力"
        />
      </article>

      <div className="middle-action-row">
        <button
          type="button"
          className={`bridge-translate-button${isTranslatingInput ? ' is-loading' : ''}`}
          disabled={isTranslatingInput}
          onClick={onTranslateFromInput}
        >
          <span className="bridge-button-icon" aria-hidden="true">
            ↳
          </span>
          <span>{isTranslatingInput ? '翻訳中...' : '翻訳'}</span>
        </button>
      </div>

      <article ref={resultCardRef} className="panel-card">
        <div className="card-header-row">
          <h2>翻訳結果</h2>
          <button
            type="button"
            className="ghost-button"
            onClick={onCopyTranslatedText}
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
  );
}
