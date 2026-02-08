import type {
  ExtensionSettings,
  OpenAIReasoningEffort,
  PendingTranslation,
  PageTranslateSettings,
  PanelTab,
  TranslationResult,
  TranslateProvider
} from './types';
import {
  DEFAULT_MODEL_BY_PROVIDER,
  normalizeOpenRouterCustomModels
} from './modelOptions';
import {
  normalizeLanguageCode,
  normalizeTargetLanguageCode
} from './languages';

const STORAGE_KEYS = {
  settings: 'diipl.settings',
  pageTranslateSettings: 'diipl.pageTranslateSettings',
  history: 'diipl.history',
  currentResult: 'diipl.currentResult',
  pendingTranslation: 'diipl.pendingTranslation',
  panelTab: 'diipl.panelTab'
} as const;

const HISTORY_LIMIT = 50;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  targetLanguage: 'ja',
  saveHistory: true,
  excludedDomains: []
};

const DEFAULT_API_KEYS: Record<TranslateProvider, string> = {
  openai: '',
  anthropic: '',
  openrouter: ''
};

const DEFAULT_OPENAI_REASONING_EFFORT: OpenAIReasoningEffort = 'medium';

export const DEFAULT_PAGE_TRANSLATE_SETTINGS: PageTranslateSettings = {
  enabled: false,
  autoTranslateLanguages: ['en'],
  excludedHosts: [],
  defaultTargetLang: 'ja',
  provider: 'openai',
  modelByProvider: {
    ...DEFAULT_MODEL_BY_PROVIDER
  },
  openRouterCustomModels: [],
  apiKeys: {
    ...DEFAULT_API_KEYS
  },
  openAIReasoningEffort: DEFAULT_OPENAI_REASONING_EFFORT,
  translationStylePrompt: ''
};

export const DEFAULT_PANEL_TAB: PanelTab = 'translate';

async function readLocalStorage<T>(key: string): Promise<T | undefined> {
  const stored = await chrome.storage.local.get(key);
  return stored[key] as T | undefined;
}

async function writeLocalStorage(key: string, value: unknown): Promise<void> {
  await chrome.storage.local.set({
    [key]: value
  });
}

export async function getSettings(): Promise<ExtensionSettings> {
  const settings = await readLocalStorage<Partial<ExtensionSettings>>(STORAGE_KEYS.settings);

  if (!settings) {
    return DEFAULT_SETTINGS;
  }

  return {
    targetLanguage: normalizeTargetLanguageCode(
      settings.targetLanguage,
      DEFAULT_SETTINGS.targetLanguage
    ),
    saveHistory: settings.saveHistory ?? DEFAULT_SETTINGS.saveHistory,
    excludedDomains: settings.excludedDomains ?? DEFAULT_SETTINGS.excludedDomains
  };
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await writeLocalStorage(STORAGE_KEYS.settings, settings);
}

export async function getPageTranslateSettings(): Promise<PageTranslateSettings> {
  const settings = await readLocalStorage<Partial<PageTranslateSettings>>(
    STORAGE_KEYS.pageTranslateSettings
  );

  if (!settings) {
    return DEFAULT_PAGE_TRANSLATE_SETTINGS;
  }

  const hasAutoTranslateLanguages = Array.isArray(settings.autoTranslateLanguages);
  const normalizedLanguages = (settings.autoTranslateLanguages ?? [])
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  const hasExcludedHosts = Array.isArray(settings.excludedHosts);
  const normalizedHosts = (settings.excludedHosts ?? [])
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  const provider = sanitizeTranslateProvider(settings.provider);

  return {
    enabled: settings.enabled ?? DEFAULT_PAGE_TRANSLATE_SETTINGS.enabled,
    autoTranslateLanguages: hasAutoTranslateLanguages
      ? Array.from(new Set(normalizedLanguages))
      : DEFAULT_PAGE_TRANSLATE_SETTINGS.autoTranslateLanguages,
    excludedHosts: hasExcludedHosts
      ? Array.from(new Set(normalizedHosts))
      : DEFAULT_PAGE_TRANSLATE_SETTINGS.excludedHosts,
    defaultTargetLang: normalizeTargetLanguageCode(
      settings.defaultTargetLang,
      DEFAULT_PAGE_TRANSLATE_SETTINGS.defaultTargetLang
    ),
    provider,
    modelByProvider: {
      openai:
        sanitizeString(settings.modelByProvider?.openai) ||
        DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.openai,
      anthropic:
        sanitizeString(settings.modelByProvider?.anthropic) ||
        DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.anthropic,
      openrouter:
        sanitizeString(settings.modelByProvider?.openrouter) ||
        DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.openrouter
    },
    openRouterCustomModels: normalizeOpenRouterCustomModels(
      settings.openRouterCustomModels ?? []
    ),
    apiKeys: {
      openai: sanitizeSecret(settings.apiKeys?.openai),
      anthropic: sanitizeSecret(settings.apiKeys?.anthropic),
      openrouter: sanitizeSecret(settings.apiKeys?.openrouter)
    },
    openAIReasoningEffort: isOpenAIReasoningEffort(settings.openAIReasoningEffort)
      ? settings.openAIReasoningEffort
      : DEFAULT_PAGE_TRANSLATE_SETTINGS.openAIReasoningEffort,
    translationStylePrompt: sanitizePrompt(settings.translationStylePrompt)
  };
}

export async function savePageTranslateSettings(
  settings: PageTranslateSettings
): Promise<void> {
  await writeLocalStorage(STORAGE_KEYS.pageTranslateSettings, settings);
}

export async function getHistory(): Promise<TranslationResult[]> {
  const history = await readLocalStorage<unknown[]>(STORAGE_KEYS.history);
  if (!history) {
    return [];
  }

  return history
    .map((entry) => sanitizeTranslationResult(entry))
    .filter((entry): entry is TranslationResult => entry !== null)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function addHistory(entry: TranslationResult): Promise<void> {
  const currentHistory = await getHistory();
  const deduplicated = currentHistory.filter((item) => item.id !== entry.id);
  const next = [entry, ...deduplicated].slice(0, HISTORY_LIMIT);
  await writeLocalStorage(STORAGE_KEYS.history, next);
}

export async function clearHistory(): Promise<void> {
  await writeLocalStorage(STORAGE_KEYS.history, []);
}

export async function getCurrentResult(): Promise<TranslationResult | null> {
  const result = await readLocalStorage<unknown>(STORAGE_KEYS.currentResult);
  return sanitizeTranslationResult(result);
}

export async function setCurrentResult(result: TranslationResult | null): Promise<void> {
  await writeLocalStorage(STORAGE_KEYS.currentResult, result);
}

export async function getPendingTranslation(): Promise<PendingTranslation | null> {
  const value = await readLocalStorage<unknown>(STORAGE_KEYS.pendingTranslation);
  return sanitizePendingTranslation(value);
}

export async function setPendingTranslation(
  pending: PendingTranslation | null
): Promise<void> {
  await writeLocalStorage(STORAGE_KEYS.pendingTranslation, pending);
}

export async function getPanelTab(): Promise<PanelTab> {
  const tab = await readLocalStorage<PanelTab | string>(STORAGE_KEYS.panelTab);
  if (tab === 'translate' || tab === 'history') {
    return tab;
  }
  return DEFAULT_PANEL_TAB;
}

export async function setPanelTab(tab: PanelTab): Promise<void> {
  await writeLocalStorage(STORAGE_KEYS.panelTab, tab);
}

export function isExcludedDomain(url: string | undefined, domains: string[]): boolean {
  if (!url || domains.length === 0) {
    return false;
  }

  try {
    const hostname = new URL(url).hostname;
    return domains.some((domainRule) => {
      const normalized = domainRule.trim().toLowerCase();
      if (!normalized) {
        return false;
      }
      return hostname === normalized || hostname.endsWith(`.${normalized}`);
    });
  } catch {
    return false;
  }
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

function sanitizeTranslationResult(value: unknown): TranslationResult | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const raw = value as Partial<TranslationResult> & {
    recommendedCandidateId?: unknown;
    candidates?: unknown;
  };

  const sourceText = sanitizeString(raw.sourceText);
  if (!sourceText) {
    return null;
  }

  const translatedText = resolveTranslatedText(raw, sourceText);

  return {
    id: sanitizeString(raw.id) || crypto.randomUUID(),
    sourceText,
    sourceLanguage: normalizeLanguageCode(raw.sourceLanguage) ?? 'ja',
    targetLanguage: normalizeLanguageCode(raw.targetLanguage) ?? 'ja',
    translatedText,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now(),
    sourceUrl: sanitizeString(raw.sourceUrl) || undefined
  };
}

function resolveTranslatedText(
  raw: Partial<TranslationResult> & {
    recommendedCandidateId?: unknown;
    candidates?: unknown;
  },
  fallback: string
): string {
  const translatedText = sanitizeString(raw.translatedText);
  if (translatedText) {
    return translatedText;
  }

  if (!Array.isArray(raw.candidates)) {
    return fallback;
  }

  const recommendedId =
    typeof raw.recommendedCandidateId === 'string' ? raw.recommendedCandidateId : '';
  const byRecommended = raw.candidates.find((candidate) => {
    if (!candidate || typeof candidate !== 'object') {
      return false;
    }
    return (candidate as { id?: unknown }).id === recommendedId;
  });

  const firstCandidate = byRecommended ?? raw.candidates[0];
  if (!firstCandidate || typeof firstCandidate !== 'object') {
    return fallback;
  }

  return sanitizeString((firstCandidate as { text?: unknown }).text) || fallback;
}

function sanitizePendingTranslation(value: unknown): PendingTranslation | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const raw = value as Partial<PendingTranslation>;
  const sourceText = sanitizeString(raw.sourceText);
  if (!sourceText) {
    return null;
  }

  return {
    id: sanitizeString(raw.id) || crypto.randomUUID(),
    sourceText,
    sourceUrl: sanitizeString(raw.sourceUrl) || undefined,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now()
  };
}

function isOpenAIReasoningEffort(
  value: unknown
): value is OpenAIReasoningEffort {
  return value === 'minimal' || value === 'low' || value === 'medium' || value === 'high';
}
