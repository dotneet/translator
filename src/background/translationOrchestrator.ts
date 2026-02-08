import { detectLanguageCodeFromText } from '../shared/mockTranslator';
import {
  detectLikelyLanguageCode,
  getBrowserPreferredLanguages,
  resolveSourceLanguagePreference,
  resolveTargetLanguageCode
} from '../shared/languages';
import {
  addHistory,
  getPageTranslateSettings,
  getSettings,
  isExcludedDomain,
  setCurrentResult
} from '../shared/storage';
import type {
  LanguageCode,
  SourceLanguageCode,
  TranslationResult
} from '../shared/types';
import { translateBatchWithProvider } from './providerTranslator';

export async function translateAndPersist(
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

  if (
    settings.saveHistory &&
    !isExcludedDomain(sourceUrl, settings.excludedDomains)
  ) {
    await addHistory(translation);
  }

  return translation;
}

export function createTranslationResult(input: {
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
