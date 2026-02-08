import type {
  ExtensionSettings,
  OpenAIReasoningEffort,
  PageTranslateSettings,
  TranslateProvider
} from './types';
import { normalizeOpenRouterCustomModels } from './modelOptions';
import { normalizeTargetLanguageCode } from './languages';

export function sanitizeExtensionSettings(
  settings: ExtensionSettings,
  defaults: ExtensionSettings
): ExtensionSettings {
  return {
    targetLanguage: normalizeTargetLanguageCode(
      settings.targetLanguage,
      defaults.targetLanguage
    ),
    saveHistory: Boolean(settings.saveHistory),
    excludedDomains: toNormalizedUniqueList(settings.excludedDomains)
  };
}

export function sanitizePageTranslateSettings(
  settings: PageTranslateSettings,
  defaults: PageTranslateSettings
): PageTranslateSettings {
  const provider = sanitizeTranslateProvider(settings.provider);

  return {
    enabled: Boolean(settings.enabled),
    autoTranslateLanguages: toNormalizedUniqueList(
      settings.autoTranslateLanguages
    ),
    excludedHosts: toNormalizedUniqueList(settings.excludedHosts),
    defaultTargetLang: normalizeTargetLanguageCode(
      settings.defaultTargetLang,
      defaults.defaultTargetLang
    ),
    provider,
    modelByProvider: {
      openai:
        sanitizeString(settings.modelByProvider?.openai) ||
        defaults.modelByProvider.openai,
      anthropic:
        sanitizeString(settings.modelByProvider?.anthropic) ||
        defaults.modelByProvider.anthropic,
      openrouter:
        sanitizeString(settings.modelByProvider?.openrouter) ||
        defaults.modelByProvider.openrouter
    },
    openRouterCustomModels: normalizeOpenRouterCustomModels(
      settings.openRouterCustomModels ?? []
    ),
    apiKeys: {
      openai: sanitizeSecret(settings.apiKeys?.openai),
      anthropic: sanitizeSecret(settings.apiKeys?.anthropic),
      openrouter: sanitizeSecret(settings.apiKeys?.openrouter)
    },
    openAIReasoningEffort: isOpenAIReasoningEffort(
      settings.openAIReasoningEffort
    )
      ? settings.openAIReasoningEffort
      : defaults.openAIReasoningEffort,
    translationStylePrompt: sanitizePrompt(settings.translationStylePrompt)
  };
}

export function sanitizeTranslateProvider(value: unknown): TranslateProvider {
  if (value === 'anthropic') {
    return 'anthropic';
  }

  if (value === 'openrouter') {
    return 'openrouter';
  }

  return 'openai';
}

export function sanitizeSecret(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

export function sanitizeString(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

export function sanitizePrompt(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.replace(/\r\n/g, '\n').trim();
  return normalized.length <= 2000 ? normalized : normalized.slice(0, 2000);
}

export function isOpenAIReasoningEffort(
  value: unknown
): value is OpenAIReasoningEffort {
  return (
    value === 'minimal' ||
    value === 'low' ||
    value === 'medium' ||
    value === 'high'
  );
}

function toNormalizedUniqueList(values: string[]): string[] {
  return Array.from(
    new Set(values.map((value) => value.trim().toLowerCase()).filter(Boolean))
  );
}
