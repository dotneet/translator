import type {
  PageTranslateControlAction,
  TabCommandMessage
} from '../shared/types';
import { getTabById } from './sidePanelService';

const HTTP_URL_PATTERN = /^https?:\/\//i;

export interface SendPageTranslateResult {
  ok: boolean;
  error?: string;
}

export interface InjectionResult {
  ok: boolean;
  error?: string;
}

export interface TabCommandGatewayDeps {
  getTabById: (tabId: number) => Promise<chrome.tabs.Tab | undefined>;
  sendTabMessage: (tabId: number, message: TabCommandMessage) => Promise<void>;
  injectContentScript: (tabId: number) => Promise<void>;
  wait: (ms: number) => Promise<void>;
}

const DEFAULT_DEPS: TabCommandGatewayDeps = {
  getTabById,
  sendTabMessage: (tabId, message) => chrome.tabs.sendMessage(tabId, message),
  injectContentScript: (tabId) =>
    chrome.scripting
      .executeScript({
        target: {
          tabId
        },
        files: ['content-loader.js']
      })
      .then(() => undefined),
  wait: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    })
};

export function createTabCommandGateway(
  deps: TabCommandGatewayDeps = DEFAULT_DEPS
): {
  sendPageTranslateCommand: (
    tabId: number,
    action: PageTranslateControlAction
  ) => Promise<SendPageTranslateResult>;
} {
  async function sendPageTranslateCommand(
    tabId: number,
    action: PageTranslateControlAction
  ): Promise<SendPageTranslateResult> {
    const tab = await deps.getTabById(tabId);
    if (tab?.url && !isPageTranslateSupportedUrl(tab.url)) {
      return {
        ok: false,
        error:
          'このページではページ翻訳を実行できません。http/httpsページで再実行してください。'
      };
    }

    const message: TabCommandMessage = {
      type: 'EXECUTE_PAGE_TRANSLATE_COMMAND',
      payload: {
        action
      }
    };

    const firstAttempt = await trySendTabCommand(tabId, message);
    if (firstAttempt.ok) {
      return {
        ok: true
      };
    }

    console.warn(
      '[diipl] failed to send page translate command. retry with inject:',
      firstAttempt.error ?? 'unknown error'
    );

    const injected = await ensureContentScriptInjected(tabId);
    if (!injected.ok) {
      return {
        ok: false,
        error: injected.error
          ? `ページ翻訳を開始できませんでした: ${injected.error}`
          : 'ページ翻訳を開始できませんでした。対象ページを再読み込みして再実行してください。'
      };
    }

    const retryAttempt = await trySendTabCommandWithRetry(tabId, message, {
      maxAttempts: 4,
      initialDelayMs: 100
    });

    if (retryAttempt.ok) {
      return {
        ok: true
      };
    }

    console.warn(
      '[diipl] failed to send page translate command after inject:',
      retryAttempt.error ?? 'unknown error'
    );
    return {
      ok: false,
      error:
        'ページ翻訳コマンドの送信に失敗しました。対象ページを再読み込みして再実行してください。'
    };
  }

  async function ensureContentScriptInjected(
    tabId: number
  ): Promise<InjectionResult> {
    try {
      await deps.injectContentScript(tabId);
      return {
        ok: true
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const normalized = normalizeContentScriptInjectionError(message);
      console.warn('[diipl] failed to inject content script:', normalized);
      return {
        ok: false,
        error: normalized
      };
    }
  }

  async function trySendTabCommand(
    tabId: number,
    message: TabCommandMessage
  ): Promise<SendPageTranslateResult> {
    try {
      await deps.sendTabMessage(tabId, message);
      return {
        ok: true
      };
    } catch (error) {
      const messageText =
        error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        error: messageText
      };
    }
  }

  async function trySendTabCommandWithRetry(
    tabId: number,
    message: TabCommandMessage,
    options: {
      maxAttempts: number;
      initialDelayMs: number;
    }
  ): Promise<SendPageTranslateResult> {
    let lastError: string | undefined;

    for (let attempt = 0; attempt < options.maxAttempts; attempt += 1) {
      if (attempt > 0) {
        const waitMs = options.initialDelayMs * 2 ** (attempt - 1);
        await deps.wait(waitMs);
      }

      const result = await trySendTabCommand(tabId, message);
      if (result.ok) {
        return result;
      }

      lastError = result.error;
      if (!isRetryableSendMessageError(result.error ?? '')) {
        break;
      }
    }

    return {
      ok: false,
      error: lastError
    };
  }

  return {
    sendPageTranslateCommand
  };
}

export const tabCommandGateway = createTabCommandGateway();

export async function sendPageTranslateCommand(
  tabId: number,
  action: PageTranslateControlAction
): Promise<SendPageTranslateResult> {
  return tabCommandGateway.sendPageTranslateCommand(tabId, action);
}

export function isPageTranslateSupportedUrl(url: string): boolean {
  return HTTP_URL_PATTERN.test(url);
}

export function isRetryableSendMessageError(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('could not establish connection') ||
    normalized.includes('receiving end does not exist') ||
    normalized.includes('message port closed before a response was received')
  );
}

export function normalizeContentScriptInjectionError(message: string): string {
  const lower = message.toLowerCase();

  if (
    lower.includes('cannot access contents of the page') ||
    lower.includes('must request permission to access the respective host')
  ) {
    return 'このページへのアクセス権限が不足しています。拡張機能を再読み込みして再実行してください。';
  }

  if (
    lower.includes('chrome://') ||
    lower.includes('chrome web store') ||
    lower.includes('extensions gallery cannot be scripted')
  ) {
    return 'このページはChromeの制限により翻訳できません。通常のWebページで再実行してください。';
  }

  return message;
}
