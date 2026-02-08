import { detectLanguageCodeFromText } from '../shared/mockTranslator';
import {
  detectLikelyLanguageCode,
  getBrowserPreferredLanguages,
  normalizeSourceLanguageCode,
  normalizeTargetLanguageCode,
  resolveSourceLanguagePreference,
  resolveTargetLanguageCode
} from '../shared/languages';
import { normalizeOpenRouterCustomModels } from '../shared/modelOptions';
import {
  DEFAULT_SETTINGS,
  DEFAULT_PAGE_TRANSLATE_SETTINGS,
  DEFAULT_PANEL_TAB,
  addHistory,
  clearHistory,
  getCurrentResult,
  getHistory,
  getPendingTranslation,
  getPageTranslateSettings,
  getPanelTab,
  getSettings,
  isExcludedDomain,
  savePageTranslateSettings,
  saveSettings,
  setCurrentResult,
  setPendingTranslation,
  setPanelTab
} from '../shared/storage';
import type {
  AppState,
  CommandMode,
  ExtensionSettings,
  LanguageCode,
  OpenAIReasoningEffort,
  PageTranslateControlAction,
  PageTranslateSettings,
  PanelTab,
  RuntimeRequest,
  RuntimeResponse,
  SelectionCommandMessage,
  TabCommandMessage,
  PendingTranslation,
  SourceLanguageCode,
  TranslationResult,
  TranslateProvider
} from '../shared/types';
import { translateBatchWithProvider } from './providerTranslator';

const CONTEXT_MENU_TRANSLATE_SELECTION_ID = 'diipl.translate-selection';
const CONTEXT_MENU_TRANSLATE_PAGE_ID = 'diipl.translate-page';
const HTTP_URL_PATTERN = /^https?:\/\//i;

interface SendPageTranslateResult {
  ok: boolean;
  error?: string;
}

interface InjectionResult {
  ok: boolean;
  error?: string;
}

chrome.runtime.onInstalled.addListener(() => {
  void setupContextMenu();
  void setupActionClickBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  console.info('[diipl] service worker started');
  void setupContextMenu();
  void setupActionClickBehavior();
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) {
    return;
  }

  void openSidePanel(tab.id, 'translate');
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_TRANSLATE_SELECTION_ID && info.selectionText) {
    const selectionText = info.selectionText;

    void (async () => {
      const result = await translateAndPersist(selectionText, tab?.url);
      await setCurrentResult(result);
      await setPanelTab('translate');

      if (tab?.id !== undefined) {
        await openSidePanel(tab.id, 'translate');
      }
    })().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[diipl] context menu selection handler error:', message);
    });

    return;
  }

  if (info.menuItemId === CONTEXT_MENU_TRANSLATE_PAGE_ID && tab?.id !== undefined) {
    const tabId = tab.id;
    void (async () => {
      try {
        await openSidePanel(tabId, 'translate');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn('[diipl] failed to open side panel before page translate:', message);
      }
      const result = await sendPageTranslateCommand(tabId, 'start');
      if (!result.ok) {
        console.warn(
          '[diipl] failed to start page translation from context menu:',
          result.error ?? 'unknown error'
        );
      }
    })().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[diipl] context menu page translate handler error:', message);
    });
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'translate-selection') {
    void requestSelectionCommand('translate');
    return;
  }

  if (command === 'translate-page') {
    void requestPageTranslateCommand('start');
  }
});

chrome.runtime.onMessage.addListener((rawRequest, sender, sendResponse) => {
  if (!isRuntimeRequest(rawRequest)) {
    sendResponse({
      ok: false,
      error: 'Invalid request payload'
    } satisfies RuntimeResponse<never>);
    return;
  }

  void handleRequest(rawRequest, sender)
    .then((response) => {
      sendResponse(response);
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unknown runtime error';
      sendResponse({
        ok: false,
        error: message
      } satisfies RuntimeResponse<never>);
    });

  return true;
});

async function setupContextMenu(): Promise<void> {
  await chrome.contextMenus.removeAll();

  chrome.contextMenus.create({
    id: CONTEXT_MENU_TRANSLATE_SELECTION_ID,
    title: 'Wild Rabbitで翻訳する',
    contexts: ['selection']
  });

  chrome.contextMenus.create({
    id: CONTEXT_MENU_TRANSLATE_PAGE_ID,
    title: 'このページを翻訳',
    contexts: ['page']
  });
}

async function requestSelectionCommand(mode: CommandMode): Promise<void> {
  const activeTab = await getActiveTab();
  if (!activeTab?.id) {
    return;
  }

  const message: SelectionCommandMessage = {
    type: 'EXECUTE_SELECTION_COMMAND',
    payload: {
      mode
    }
  };

  try {
    await chrome.tabs.sendMessage(activeTab.id, message);
  } catch {
    const fallbackPanelTab: PanelTab = 'translate';
    await setPanelTab(fallbackPanelTab);

    try {
      await openSidePanel(activeTab.id, fallbackPanelTab);
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error);
      console.warn('[diipl] failed to open side panel from command:', messageText);
    }
  }
}

async function requestPageTranslateCommand(
  action: PageTranslateControlAction
): Promise<void> {
  const activeTab = await getActiveTab();
  if (!activeTab?.id) {
    return;
  }

  const result = await sendPageTranslateCommand(activeTab.id, action);
  if (!result.ok) {
    console.warn(
      '[diipl] page translate command was not delivered:',
      result.error ?? 'unknown error'
    );
  }
}

async function sendPageTranslateCommand(
  tabId: number,
  action: PageTranslateControlAction
): Promise<SendPageTranslateResult> {
  const tab = await getTabById(tabId);
  if (tab?.url && !isPageTranslateSupportedUrl(tab.url)) {
    return {
      ok: false,
      error: 'このページではページ翻訳を実行できません。http/httpsページで再実行してください。'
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
    error: 'ページ翻訳コマンドの送信に失敗しました。対象ページを再読み込みして再実行してください。'
  };
}

async function handleRequest(
  request: RuntimeRequest,
  sender: chrome.runtime.MessageSender
): Promise<RuntimeResponse<unknown>> {
  switch (request.type) {
    case 'TRANSLATE_TEXT': {
      const text = request.payload.text.trim();
      if (!text) {
        return {
          ok: false,
          error: 'Text is empty'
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
        result = await translateAndPersist(text, sourceUrl, sourceLanguage);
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
      const targetTabId = request.payload?.tabId ?? sender.tab?.id ?? (await getActiveTabId());
      const nextPanelTab = request.payload?.panelTab;

      if (targetTabId === undefined) {
        return {
          ok: false,
          error: '対象タブを取得できませんでした。'
        };
      }

      await openSidePanel(targetTabId, nextPanelTab);

      return {
        ok: true,
        data: null
      };
    }

    case 'PAGE_TRANSLATE_CONTROL': {
      const targetTabId = request.payload.tabId ?? sender.tab?.id ?? (await getActiveTabId());
      if (targetTabId === undefined) {
        return {
          ok: false,
          error: '翻訳対象のタブを取得できませんでした。'
        };
      }

      const result = await sendPageTranslateCommand(targetTabId, request.payload.action);
      if (!result.ok) {
        return {
          ok: false,
          error:
            result.error ??
            'ページ翻訳コマンドを送信できませんでした。対象タブを表示して再実行してください。'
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
      const sanitized = sanitizeSettings(request.payload.settings);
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
      const sanitized = sanitizePageTranslateSettings(request.payload.settings);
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
          error: 'Selected history item not found'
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
        error: 'Unsupported request'
      };
  }
}

async function openSidePanel(tabId: number, panelTab?: PanelTab): Promise<void> {
  const nextPanelTab = panelTab ?? DEFAULT_PANEL_TAB;
  const openPromise = chrome.sidePanel.open({ tabId });
  void setPanelTab(nextPanelTab);
  await openPromise;
}

async function setupActionClickBehavior(): Promise<void> {
  try {
    await chrome.sidePanel.setPanelBehavior({
      openPanelOnActionClick: true
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('[diipl] failed to set action click behavior:', message);
  }
}

async function ensureContentScriptInjected(tabId: number): Promise<InjectionResult> {
  try {
    await chrome.scripting.executeScript({
      target: {
        tabId
      },
      files: ['content-loader.js']
    });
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

function isPageTranslateSupportedUrl(url: string): boolean {
  return HTTP_URL_PATTERN.test(url);
}

async function trySendTabCommand(
  tabId: number,
  message: TabCommandMessage
): Promise<SendPageTranslateResult> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
    return {
      ok: true
    };
  } catch (error) {
    const messageText = error instanceof Error ? error.message : String(error);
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
      await delay(waitMs);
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

function isRetryableSendMessageError(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('could not establish connection') ||
    normalized.includes('receiving end does not exist') ||
    normalized.includes('message port closed before a response was received')
  );
}

async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function normalizeContentScriptInjectionError(message: string): string {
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

async function getTabById(tabId: number): Promise<chrome.tabs.Tab | undefined> {
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return undefined;
  }
}

async function translateAndPersist(
  sourceText: string,
  sourceUrl?: string,
  sourceLanguagePreference: SourceLanguageCode = 'auto'
): Promise<TranslationResult> {
  const [settings, pageSettings] = await Promise.all([
    getSettings(),
    getPageTranslateSettings()
  ]);

  const resolvedTargetLanguage = resolveTargetLanguageCode(
    settings.targetLanguage,
    getBrowserPreferredLanguages()
  );
  const resolvedSourceLanguage = resolveSourceLanguagePreference(
    sourceLanguagePreference,
    sourceText
  ).language;

  const [translatedText] = await translateBatchWithProvider({
    texts: [sourceText],
    settings: pageSettings,
    targetLanguage: resolvedTargetLanguage,
    sourceLanguage: resolvedSourceLanguage ?? undefined
  });

  const translation = createTranslationResult({
    sourceText,
    translatedText: translatedText ?? sourceText,
    sourceLanguage: resolvedSourceLanguage ?? undefined,
    targetLanguage: resolvedTargetLanguage,
    sourceUrl
  });

  await setCurrentResult(translation);

  if (settings.saveHistory && !isExcludedDomain(sourceUrl, settings.excludedDomains)) {
    await addHistory(translation);
  }

  return translation;
}

async function getAppState(): Promise<AppState> {
  const [currentResult, pendingTranslation, history, settings, panelTab] = await Promise.all([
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

function sanitizeSettings(settings: ExtensionSettings): ExtensionSettings {
  const targetLanguage = normalizeTargetLanguageCode(
    settings.targetLanguage,
    DEFAULT_SETTINGS.targetLanguage
  );
  const saveHistory = Boolean(settings.saveHistory);
  const excludedDomains = Array.from(
    new Set(
      settings.excludedDomains
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  return {
    targetLanguage,
    saveHistory,
    excludedDomains
  };
}

function sanitizePageTranslateSettings(
  settings: PageTranslateSettings
): PageTranslateSettings {
  const provider = sanitizeTranslateProvider(settings.provider);

  const autoTranslateLanguages = Array.from(
    new Set(
      settings.autoTranslateLanguages
        .map((language) => language.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  const excludedHosts = Array.from(
    new Set(
      settings.excludedHosts
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  const modelByProvider = {
    openai:
      sanitizeString(settings.modelByProvider?.openai) ||
      DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.openai,
    anthropic:
      sanitizeString(settings.modelByProvider?.anthropic) ||
      DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.anthropic,
    openrouter:
      sanitizeString(settings.modelByProvider?.openrouter) ||
      DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.openrouter
  };
  const openRouterCustomModels = normalizeOpenRouterCustomModels(
    settings.openRouterCustomModels ?? []
  );

  const apiKeys = {
    openai: sanitizeSecret(settings.apiKeys?.openai),
    anthropic: sanitizeSecret(settings.apiKeys?.anthropic),
    openrouter: sanitizeSecret(settings.apiKeys?.openrouter)
  };

  const openAIReasoningEffort = isOpenAIReasoningEffort(settings.openAIReasoningEffort)
    ? settings.openAIReasoningEffort
    : DEFAULT_PAGE_TRANSLATE_SETTINGS.openAIReasoningEffort;
  const translationStylePrompt = sanitizePrompt(settings.translationStylePrompt);

  return {
    enabled: Boolean(settings.enabled),
    autoTranslateLanguages,
    excludedHosts,
    defaultTargetLang: normalizeTargetLanguageCode(
      settings.defaultTargetLang,
      DEFAULT_PAGE_TRANSLATE_SETTINGS.defaultTargetLang
    ),
    provider,
    modelByProvider,
    openRouterCustomModels,
    apiKeys,
    openAIReasoningEffort,
    translationStylePrompt
  };
}

function createTranslationResult(input: {
  sourceText: string;
  translatedText: string;
  sourceLanguage?: LanguageCode;
  targetLanguage: LanguageCode;
  sourceUrl?: string;
}): TranslationResult {
  const sourceText = normalizeText(input.sourceText, 800);
  const translatedText = normalizeText(input.translatedText, 800) || sourceText;
  const sourceLanguage =
    input.sourceLanguage ??
    detectLikelyLanguageCode(sourceText) ??
    detectLanguageCodeFromText(sourceText);

  return {
    id: crypto.randomUUID(),
    sourceText,
    sourceLanguage,
    targetLanguage: input.targetLanguage,
    translatedText,
    createdAt: Date.now(),
    sourceUrl: input.sourceUrl
  };
}

function normalizeText(value: string, maxLength: number): string {
  const compact = value.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLength) {
    return compact;
  }
  return `${compact.slice(0, maxLength)}...`;
}

function sanitizeSecret(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

function sanitizeString(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

function sanitizePrompt(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.replace(/\r\n/g, '\n').trim();
  return normalized.length <= 2000 ? normalized : normalized.slice(0, 2000);
}

function sanitizeTranslateProvider(value: unknown): TranslateProvider {
  if (value === 'anthropic') {
    return 'anthropic';
  }

  if (value === 'openrouter') {
    return 'openrouter';
  }

  return 'openai';
}

function isOpenAIReasoningEffort(
  value: unknown
): value is OpenAIReasoningEffort {
  return value === 'minimal' || value === 'low' || value === 'medium' || value === 'high';
}

function isRuntimeRequest(value: unknown): value is RuntimeRequest {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return typeof (value as { type?: unknown }).type === 'string';
}

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const tabs = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });

  return tabs[0];
}

async function getActiveTabId(): Promise<number | undefined> {
  const activeTab = await getActiveTab();
  return activeTab?.id;
}
