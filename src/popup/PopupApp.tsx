import { useCallback, useEffect, useMemo, useState } from 'react';
import { copyTextToClipboard } from '../shared/clipboard';
import { t } from '../shared/i18n';
import { getPageTranslateStatusText } from '../shared/pageTranslateStatusText';
import { sendRuntimeMessage } from '../shared/runtime';
import type {
  AppState,
  PageTranslateControlAction,
  TranslationResult
} from '../shared/types';

export const PopupApp = () => {
  const [input, setInput] = useState('');
  const [currentResult, setCurrentResult] = useState<TranslationResult | null>(
    null
  );
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isPageTranslating, setIsPageTranslating] = useState(false);
  const [pageTranslateStatus, setPageTranslateStatus] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const translatedText = useMemo(
    () => currentResult?.translatedText ?? '',
    [currentResult]
  );

  const loadActiveTabId = useCallback(async (): Promise<void> => {
    try {
      const tabs = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true
      });

      setActiveTabId(tabs[0]?.id ?? null);
    } catch {
      setActiveTabId(null);
    }
  }, []);

  const loadCurrentResult = useCallback(async (): Promise<void> => {
    const response = await sendRuntimeMessage<AppState>({
      type: 'GET_APP_STATE'
    });

    if (!response.ok) {
      setError(response.error);
      return;
    }

    setCurrentResult(response.data.currentResult);
    setError(null);
  }, []);

  useEffect(() => {
    void loadCurrentResult();
    void loadActiveTabId();
  }, [loadCurrentResult, loadActiveTabId]);

  const translateInput = async (): Promise<void> => {
    const text = input.trim();
    if (!text) {
      setError(t('popup_error_input_required'));
      return;
    }

    setIsTranslating(true);

    const response = await sendRuntimeMessage<TranslationResult>({
      type: 'TRANSLATE_TEXT',
      payload: {
        text
      }
    });

    setIsTranslating(false);

    if (!response.ok) {
      setError(response.error);
      return;
    }

    setError(null);
    setCurrentResult(response.data);
  };

  const openPanel = async (): Promise<void> => {
    if (activeTabId === null) {
      setError(t('popup_error_active_tab_loading'));
      return;
    }

    const response = await sendRuntimeMessage<null>({
      type: 'OPEN_SIDE_PANEL',
      payload: {
        panelTab: 'translate',
        tabId: activeTabId
      }
    });

    if (!response.ok) {
      const fallbackMessage = response.error.includes('user gesture')
        ? t('popup_error_open_panel_user_gesture')
        : response.error;
      setError(fallbackMessage);
      return;
    }

    setError(null);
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
      setError(response.error);
      return;
    }

    setError(null);

    const completedStatus = getPageTranslateStatusText(action, 'completed');
    if (completedStatus) {
      setPageTranslateStatus(completedStatus);
    }
  };

  const copyText = async (value: string): Promise<void> => {
    if (!value) {
      return;
    }

    try {
      await copyTextToClipboard(value);
      setError(null);
    } catch {
      setError(t('popup_error_copy_failed'));
    }
  };

  return (
    <main className="popup-root">
      <header className="popup-header">
        <h1>Wild Rabbit</h1>
        <p>{t('popup_header_subtitle')}</p>
      </header>

      <section className="popup-section">
        <div className="result-header">
          <h2>{t('popup_section_page_translate')}</h2>
        </div>

        <div className="popup-actions">
          <button
            type="button"
            className="primary-button"
            disabled={isPageTranslating}
            onClick={() => {
              void controlPageTranslate('start');
            }}
          >
            {t('popup_action_translate_page')}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={isPageTranslating}
            onClick={() => {
              void controlPageTranslate('toggle-original');
            }}
          >
            {t('popup_action_toggle_original')}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={isPageTranslating}
            onClick={() => {
              void controlPageTranslate('retranslate');
            }}
          >
            {t('popup_action_retranslate')}
          </button>
        </div>

        {pageTranslateStatus ? (
          <p className="popup-info">{pageTranslateStatus}</p>
        ) : null}
      </section>

      <section className="popup-section">
        <textarea
          className="popup-textarea"
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
          }}
          placeholder={t('popup_input_placeholder')}
        />

        <div className="popup-actions">
          <button
            type="button"
            className="primary-button"
            disabled={isTranslating}
            onClick={() => {
              void translateInput();
            }}
          >
            {isTranslating
              ? t('popup_action_translating')
              : t('popup_action_translate')}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={activeTabId === null}
            onClick={() => {
              void openPanel();
            }}
          >
            {t('popup_action_open_panel')}
          </button>
        </div>
      </section>

      {error ? <p className="popup-error">{error}</p> : null}

      <section className="popup-section">
        <div className="result-header">
          <h2>{t('popup_section_latest_result')}</h2>
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              void loadCurrentResult();
            }}
          >
            {t('common_refresh')}
          </button>
        </div>

        {!currentResult || !translatedText ? (
          <p className="empty-text">{t('popup_empty_result')}</p>
        ) : (
          <>
            <p className="result-meta">
              {currentResult.sourceLanguage.toUpperCase()} →{' '}
              {currentResult.targetLanguage.toUpperCase()}
            </p>
            <p className="result-text">{translatedText}</p>
            <div className="popup-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  void copyText(translatedText);
                }}
              >
                {t('popup_action_copy_translation')}
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
};
