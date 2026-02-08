import type {
  LanguageCode,
  SourceLanguageCode,
  TargetLanguageCode,
  UiLocale
} from './types';
import { getUiLocale, type I18nKey, tForLocale } from './i18n';

export interface TargetLanguageOption {
  value: TargetLanguageCode;
  label: string;
}

export interface SourceLanguageOption {
  value: SourceLanguageCode;
  label: string;
}

export type SourceLanguageResolutionReason =
  | 'selected'
  | 'detected'
  | 'fallback-previous'
  | 'fallback-model';

export interface SourceLanguageResolution {
  language: LanguageCode | null;
  reason: SourceLanguageResolutionReason;
}

const SUPPORTED_LANGUAGE_CODES: readonly LanguageCode[] = [
  'ja',
  'en',
  'zh',
  'ko',
  'es',
  'fr',
  'de',
  'it',
  'pt',
  'ru',
  'ar',
  'hi'
] as const;

const LATIN_SCRIPT_LANGUAGE_STOPWORDS: Record<string, readonly string[]> = {
  en: [
    'the',
    'and',
    'is',
    'are',
    'to',
    'of',
    'in',
    'for',
    'with',
    'this',
    'that',
    'you',
    'we'
  ],
  es: [
    'el',
    'la',
    'los',
    'las',
    'de',
    'y',
    'que',
    'en',
    'para',
    'con',
    'por',
    'una',
    'un'
  ],
  fr: [
    'le',
    'la',
    'les',
    'de',
    'et',
    'que',
    'en',
    'pour',
    'avec',
    'une',
    'un',
    'des',
    'est'
  ],
  de: [
    'der',
    'die',
    'das',
    'und',
    'ist',
    'nicht',
    'mit',
    'auf',
    'für',
    'zu',
    'ein',
    'eine',
    'den'
  ],
  it: [
    'il',
    'la',
    'di',
    'e',
    'che',
    'in',
    'per',
    'con',
    'non',
    'una',
    'un',
    'del',
    'della'
  ],
  pt: [
    'o',
    'a',
    'os',
    'as',
    'de',
    'e',
    'que',
    'em',
    'para',
    'com',
    'não',
    'uma',
    'um'
  ]
};

const LATIN_LANGUAGE_SPECIAL_CHAR_PATTERNS: Array<{
  language: LanguageCode;
  pattern: RegExp;
}> = [
  { language: 'es', pattern: /[ñ¿¡]/u },
  { language: 'pt', pattern: /[ãõç]/u },
  { language: 'fr', pattern: /[œêëàâçîïôûùüÿ]/u },
  { language: 'de', pattern: /[äöüß]/u },
  { language: 'it', pattern: /[ìòà]/u }
];

const JAPANESE_SCRIPT_PATTERN = /[\u3040-\u30ff]/u;
const JAPANESE_COMMON_WORD_PATTERN =
  /(?:です|ます|でした|ません|する|した|して|から|まで|ので|として|など|の|に|は|を|が|へ|で|と)/u;
const CJK_PATTERN = /[\u3400-\u9fff]/u;
const HANGUL_PATTERN = /[\uac00-\ud7af]/u;
const CYRILLIC_PATTERN = /[\u0400-\u04ff]/u;
const ARABIC_PATTERN = /[\u0600-\u06ff]/u;
const DEVANAGARI_PATTERN = /[\u0900-\u097f]/u;

const LATIN_TOKEN_PATTERN = /\p{L}+/gu;

const LANGUAGE_LABEL_KEYS: Record<LanguageCode, I18nKey> = {
  ja: 'language_name_ja',
  en: 'language_name_en',
  zh: 'language_name_zh',
  ko: 'language_name_ko',
  es: 'language_name_es',
  fr: 'language_name_fr',
  de: 'language_name_de',
  it: 'language_name_it',
  pt: 'language_name_pt',
  ru: 'language_name_ru',
  ar: 'language_name_ar',
  hi: 'language_name_hi'
};

export const LANGUAGE_LABELS_EN: Record<LanguageCode, string> = {
  ja: 'Japanese',
  en: 'English',
  zh: 'Chinese',
  ko: 'Korean',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  ar: 'Arabic',
  hi: 'Hindi'
};

export function getTargetLanguageOptions(
  uiLocale: UiLocale = getUiLocale()
): TargetLanguageOption[] {
  return [
    {
      value: 'auto',
      label: tByLocale('language_option_auto_browser', uiLocale)
    },
    ...SUPPORTED_LANGUAGE_CODES.map((code) => ({
      value: code,
      label: getLanguageDisplayLabel(code, uiLocale)
    }))
  ];
}

export function getSourceLanguageOptions(
  uiLocale: UiLocale = getUiLocale()
): SourceLanguageOption[] {
  return [
    {
      value: 'auto',
      label: tByLocale('language_option_auto_input', uiLocale)
    },
    ...SUPPORTED_LANGUAGE_CODES.map((code) => ({
      value: code,
      label: getLanguageDisplayLabel(code, uiLocale)
    }))
  ];
}

export function isLanguageCode(value: unknown): value is LanguageCode {
  if (typeof value !== 'string') {
    return false;
  }
  return (SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(value);
}

export function isTargetLanguageCode(
  value: unknown
): value is TargetLanguageCode {
  return value === 'auto' || isLanguageCode(value);
}

export function isSourceLanguageCode(
  value: unknown
): value is SourceLanguageCode {
  return value === 'auto' || isLanguageCode(value);
}

export function normalizeLanguageCode(value: unknown): LanguageCode | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (isLanguageCode(normalized)) {
    return normalized;
  }

  const base = normalized.split(/[-_]/)[0];
  if (!base) {
    return null;
  }

  if (base === 'zh') {
    return 'zh';
  }

  if (base === 'pt') {
    return 'pt';
  }

  if (base === 'ja') {
    return 'ja';
  }

  if (base === 'en') {
    return 'en';
  }

  if (base === 'ko') {
    return 'ko';
  }

  if (base === 'es') {
    return 'es';
  }

  if (base === 'fr') {
    return 'fr';
  }

  if (base === 'de') {
    return 'de';
  }

  if (base === 'it') {
    return 'it';
  }

  if (base === 'ru') {
    return 'ru';
  }

  if (base === 'ar') {
    return 'ar';
  }

  if (base === 'hi') {
    return 'hi';
  }

  return null;
}

export function detectLikelyLanguageCode(text: string): LanguageCode | null {
  const normalized = text.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (normalized.length < 2) {
    return null;
  }

  if (JAPANESE_SCRIPT_PATTERN.test(normalized)) {
    return 'ja';
  }

  if (HANGUL_PATTERN.test(normalized)) {
    return 'ko';
  }

  if (CYRILLIC_PATTERN.test(normalized)) {
    return 'ru';
  }

  if (ARABIC_PATTERN.test(normalized)) {
    return 'ar';
  }

  if (DEVANAGARI_PATTERN.test(normalized)) {
    return 'hi';
  }

  if (CJK_PATTERN.test(normalized)) {
    if (JAPANESE_COMMON_WORD_PATTERN.test(normalized)) {
      return 'ja';
    }
    return 'zh';
  }

  const latinTokens = normalized.match(LATIN_TOKEN_PATTERN) ?? [];
  if (latinTokens.length === 0) {
    return null;
  }

  const scores: Record<LanguageCode, number> = {
    ja: 0,
    en: 0,
    zh: 0,
    ko: 0,
    es: 0,
    fr: 0,
    de: 0,
    it: 0,
    pt: 0,
    ru: 0,
    ar: 0,
    hi: 0
  };

  LATIN_LANGUAGE_SPECIAL_CHAR_PATTERNS.forEach(({ language, pattern }) => {
    if (pattern.test(normalized)) {
      scores[language] += 2.5;
    }
  });

  latinTokens.forEach((token) => {
    const compact = token.trim();
    if (!compact) {
      return;
    }

    Object.entries(LATIN_SCRIPT_LANGUAGE_STOPWORDS).forEach(
      ([language, words]) => {
        if (words.includes(compact)) {
          scores[language as LanguageCode] += 2;
        }
      }
    );
  });

  const ranked = (Object.entries(scores) as Array<[LanguageCode, number]>).sort(
    (a, b) => b[1] - a[1]
  );

  const [topLanguage, topScore] = ranked[0] ?? [null, 0];
  const secondScore = ranked[1]?.[1] ?? 0;
  if (topLanguage && topScore >= 2 && topScore - secondScore >= 1) {
    return topLanguage;
  }

  const asciiLetterCount = Array.from(normalized).filter((char) =>
    /[a-z]/.test(char)
  ).length;
  if (asciiLetterCount >= 6) {
    return 'en';
  }

  return null;
}

export function normalizeTargetLanguageCode(
  value: unknown,
  fallback: TargetLanguageCode
): TargetLanguageCode {
  if (value === 'auto') {
    return 'auto';
  }

  const normalized = normalizeLanguageCode(value);
  return normalized ?? fallback;
}

export function normalizeSourceLanguageCode(
  value: unknown,
  fallback: SourceLanguageCode
): SourceLanguageCode {
  if (value === 'auto') {
    return 'auto';
  }

  const normalized = normalizeLanguageCode(value);
  return normalized ?? fallback;
}

export function getBrowserPreferredLanguages(): string[] {
  const values: string[] = [];

  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage) {
      values.push(chrome.i18n.getUILanguage());
    }
  } catch {
    // Ignore and continue with navigator values.
  }

  if (typeof navigator !== 'undefined') {
    if (Array.isArray(navigator.languages)) {
      values.push(...navigator.languages);
    }
    if (navigator.language) {
      values.push(navigator.language);
    }
  }

  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean))
  );
}

export function resolveTargetLanguageCode(
  targetLanguage: TargetLanguageCode,
  preferredLanguages: readonly string[],
  fallback: LanguageCode = 'ja'
): LanguageCode {
  if (targetLanguage !== 'auto') {
    return targetLanguage;
  }

  for (const value of preferredLanguages) {
    const normalized = normalizeLanguageCode(value);
    if (normalized) {
      return normalized;
    }
  }

  return fallback;
}

export function resolveSourceLanguagePreference(
  sourceLanguage: SourceLanguageCode,
  text: string,
  previousLanguage?: LanguageCode | null
): SourceLanguageResolution {
  if (sourceLanguage !== 'auto') {
    return {
      language: sourceLanguage,
      reason: 'selected'
    };
  }

  const detectedLanguage = detectLikelyLanguageCode(text);
  if (detectedLanguage) {
    return {
      language: detectedLanguage,
      reason: 'detected'
    };
  }

  if (previousLanguage) {
    return {
      language: previousLanguage,
      reason: 'fallback-previous'
    };
  }

  return {
    language: null,
    reason: 'fallback-model'
  };
}

export function getLanguageDisplayLabel(
  code: LanguageCode,
  uiLocale: UiLocale = getUiLocale()
): string {
  return tByLocale(LANGUAGE_LABEL_KEYS[code], uiLocale);
}

function tByLocale(key: I18nKey, uiLocale: UiLocale): string {
  return tForLocale(key, uiLocale);
}
