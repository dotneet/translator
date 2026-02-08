import type {
  ExtensionSettings,
  PendingTranslation,
  PageTranslateSettings,
  PanelTab,
  TranslationResult
} from './types';
import { DEFAULT_MODEL_BY_PROVIDER } from './modelOptions';
import { normalizeLanguageCode } from './languages';
import {
  sanitizeExtensionSettings,
  sanitizePageTranslateSettings,
  sanitizeString
} from './settingsSanitizer';
import { createDefaultTranslationStyleProfiles } from './translationStyles';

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

const DEFAULT_API_KEYS: PageTranslateSettings['apiKeys'] = {
  openai: '',
  anthropic: '',
  openrouter: ''
};

const DEFAULT_OPENAI_REASONING_EFFORT: PageTranslateSettings['openAIReasoningEffort'] =
  'medium';

const DEFAULT_TRANSLATION_STYLE_PROFILES =
  createDefaultTranslationStyleProfiles();
const DEFAULT_TRANSLATION_STYLE_ID =
  DEFAULT_TRANSLATION_STYLE_PROFILES[0]?.id ?? '';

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
  translationStyleProfiles: DEFAULT_TRANSLATION_STYLE_PROFILES,
  defaultTranslationStyleId: DEFAULT_TRANSLATION_STYLE_ID,
  sidepanelInputStyleId: DEFAULT_TRANSLATION_STYLE_ID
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
  const settings = await readLocalStorage<Partial<ExtensionSettings>>(
    STORAGE_KEYS.settings
  );

  if (!settings) {
    return DEFAULT_SETTINGS;
  }

  const merged: ExtensionSettings = {
    targetLanguage: settings.targetLanguage ?? DEFAULT_SETTINGS.targetLanguage,
    saveHistory: settings.saveHistory ?? DEFAULT_SETTINGS.saveHistory,
    excludedDomains: Array.isArray(settings.excludedDomains)
      ? settings.excludedDomains
      : DEFAULT_SETTINGS.excludedDomains
  };

  return sanitizeExtensionSettings(merged, DEFAULT_SETTINGS);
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

  const merged: PageTranslateSettings = {
    enabled: settings.enabled ?? DEFAULT_PAGE_TRANSLATE_SETTINGS.enabled,
    autoTranslateLanguages: Array.isArray(settings.autoTranslateLanguages)
      ? settings.autoTranslateLanguages
      : DEFAULT_PAGE_TRANSLATE_SETTINGS.autoTranslateLanguages,
    excludedHosts: Array.isArray(settings.excludedHosts)
      ? settings.excludedHosts
      : DEFAULT_PAGE_TRANSLATE_SETTINGS.excludedHosts,
    defaultTargetLang:
      settings.defaultTargetLang ??
      DEFAULT_PAGE_TRANSLATE_SETTINGS.defaultTargetLang,
    provider: settings.provider ?? DEFAULT_PAGE_TRANSLATE_SETTINGS.provider,
    modelByProvider: {
      openai:
        settings.modelByProvider?.openai ??
        DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.openai,
      anthropic:
        settings.modelByProvider?.anthropic ??
        DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.anthropic,
      openrouter:
        settings.modelByProvider?.openrouter ??
        DEFAULT_PAGE_TRANSLATE_SETTINGS.modelByProvider.openrouter
    },
    openRouterCustomModels: settings.openRouterCustomModels ?? [],
    apiKeys: {
      openai: settings.apiKeys?.openai ?? '',
      anthropic: settings.apiKeys?.anthropic ?? '',
      openrouter: settings.apiKeys?.openrouter ?? ''
    },
    openAIReasoningEffort:
      settings.openAIReasoningEffort ??
      DEFAULT_PAGE_TRANSLATE_SETTINGS.openAIReasoningEffort,
    translationStyleProfiles:
      settings.translationStyleProfiles ??
      DEFAULT_PAGE_TRANSLATE_SETTINGS.translationStyleProfiles,
    defaultTranslationStyleId:
      settings.defaultTranslationStyleId ??
      DEFAULT_PAGE_TRANSLATE_SETTINGS.defaultTranslationStyleId,
    sidepanelInputStyleId:
      settings.sidepanelInputStyleId ??
      DEFAULT_PAGE_TRANSLATE_SETTINGS.sidepanelInputStyleId
  };

  return sanitizePageTranslateSettings(merged, DEFAULT_PAGE_TRANSLATE_SETTINGS);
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

export async function setCurrentResult(
  result: TranslationResult | null
): Promise<void> {
  await writeLocalStorage(STORAGE_KEYS.currentResult, result);
}

export async function getPendingTranslation(): Promise<PendingTranslation | null> {
  const value = await readLocalStorage<unknown>(
    STORAGE_KEYS.pendingTranslation
  );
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

export function isExcludedDomain(
  url: string | undefined,
  domains: string[]
): boolean {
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
    typeof raw.recommendedCandidateId === 'string'
      ? raw.recommendedCandidateId
      : '';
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

  return (
    sanitizeString((firstCandidate as { text?: unknown }).text) || fallback
  );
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
