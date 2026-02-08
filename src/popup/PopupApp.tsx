import { useEffect, useMemo, useState } from 'react';
import { sendRuntimeMessage } from '../shared/runtime';
import type {
  AppState,
  PageTranslateControlAction,
  TranslationResult
} from '../shared/types';

export const PopupApp = () => {
  const [input, setInput] = useState('');
  const [currentResult, setCurrentResult] = useState<TranslationResult | null>(null);
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isPageTranslating, setIsPageTranslating] = useState(false);
  const [pageTranslateStatus, setPageTranslateStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const translatedText = useMemo(() => currentResult?.translatedText ?? '', [currentResult]);

  useEffect(() => {
    void loadCurrentResult();
    void loadActiveTabId();
  }, []);

  const loadActiveTabId = async (): Promise<void> => {
    try {
      const tabs = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true
      });

      setActiveTabId(tabs[0]?.id ?? null);
    } catch {
      setActiveTabId(null);
    }
  };

  const loadCurrentResult = async (): Promise<void> => {
    const response = await sendRuntimeMessage<AppState>({
      type: 'GET_APP_STATE'
    });

    if (!response.ok) {
      setError(response.error);
      return;
    }

    setCurrentResult(response.data.currentResult);
    setError(null);
  };

  const translateInput = async (): Promise<void> => {
    const text = input.trim();
    if (!text) {
      setError('翻訳するテキストを入力してください。');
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
      setError('アクティブタブを取得中です。数秒後にもう一度お試しください。');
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
        ? 'サイドパネルを開けませんでした。拡張アイコンから再度開いてください。'
        : response.error;
      setError(fallbackMessage);
      return;
    }

    setError(null);
  };

  const controlPageTranslate = async (
    action: PageTranslateControlAction
  ): Promise<void> => {
    if (action === 'start') {
      setPageTranslateStatus('ページ翻訳を開始しています...');
    }

    if (action === 'retranslate') {
      setPageTranslateStatus('再翻訳を開始しています...');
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

    if (action === 'start') {
      setPageTranslateStatus(
        'ページ翻訳を開始しました。ページ上部の翻訳バーで進捗を確認できます。'
      );
      return;
    }

    if (action === 'retranslate') {
      setPageTranslateStatus(
        '再翻訳を開始しました。ページ上部の翻訳バーで進捗を確認できます。'
      );
      return;
    }

    if (action === 'toggle-original') {
      setPageTranslateStatus('ページ上で原文/翻訳表示を切り替えました。');
      return;
    }

    if (action === 'pause') {
      setPageTranslateStatus('ページ翻訳を一時停止しました。');
      return;
    }

    if (action === 'resume') {
      setPageTranslateStatus('ページ翻訳を再開しました。');
      return;
    }

    if (action === 'close') {
      setPageTranslateStatus('ページ翻訳バーを閉じました。');
    }
  };

  const copyText = async (value: string): Promise<void> => {
    if (!value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setError(null);
    } catch {
      setError('コピーに失敗しました。');
    }
  };

  return (
    <main className="popup-root">
      <header className="popup-header">
        <h1>diipl</h1>
        <p>手入力翻訳とページ全体翻訳をここから開始できます。</p>
      </header>

      <section className="popup-section">
        <div className="result-header">
          <h2>ページ翻訳</h2>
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
          placeholder="翻訳したい文を入力"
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
            {isTranslating ? '翻訳中...' : '翻訳する'}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={activeTabId === null}
              onClick={() => {
                void openPanel();
              }}
            >
              パネルを開く
          </button>
        </div>
      </section>

      {error ? <p className="popup-error">{error}</p> : null}

      <section className="popup-section">
        <div className="result-header">
          <h2>最新結果</h2>
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              void loadCurrentResult();
            }}
          >
            更新
          </button>
        </div>

        {!currentResult || !translatedText ? (
          <p className="empty-text">まだ翻訳結果がありません。</p>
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
                訳文をコピー
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
};
