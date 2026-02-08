import type { LanguageCode, TranslationResult } from './types';
import { detectLikelyLanguageCode } from './languages';
import { t } from './i18n';

const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u9fff]/u;

const EN_TO_JA_DICTIONARY: Record<string, string> = {
  hello: 'こんにちは',
  thanks: 'ありがとう',
  thank: 'ありがとう',
  please: 'お願いします',
  update: '更新',
  project: 'プロジェクト',
  meeting: '会議',
  schedule: '予定',
  issue: '課題',
  question: '質問',
  review: '確認',
  tomorrow: '明日',
  today: '今日',
  confirm: '確認',
  completed: '完了',
  delay: '遅延',
  request: '依頼',
  information: '情報'
};

const JA_TO_EN_DICTIONARY: Record<string, string> = {
  こんにちは: 'Hello',
  ありがとう: 'Thank you',
  お願いします: 'Please',
  更新: 'update',
  会議: 'meeting',
  予定: 'schedule',
  課題: 'issue',
  質問: 'question',
  確認: 'confirm',
  明日: 'tomorrow',
  今日: 'today',
  完了: 'completed',
  遅延: 'delay',
  依頼: 'request',
  情報: 'information'
};

function compactText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function truncateText(text: string, maxLength = 220): string {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}...`;
}

function detectLanguage(text: string): LanguageCode {
  if (JAPANESE_CHAR_PATTERN.test(text)) {
    return 'ja';
  }

  return detectLikelyLanguageCode(text) ?? 'en';
}

function tokenizeEnglish(text: string): string[] {
  return compactText(text)
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function pseudoTranslateEnToJa(text: string): string {
  const translated = tokenizeEnglish(text)
    .map((token) => {
      const normalized = token.toLowerCase().replace(/[^a-z]/g, '');
      const translatedToken = EN_TO_JA_DICTIONARY[normalized];
      return translatedToken ?? token;
    })
    .join(' ');

  return translated || t('mock_translation_unavailable_ja_output');
}

function pseudoTranslateJaToEn(text: string): string {
  let translated = compactText(text);

  Object.entries(JA_TO_EN_DICTIONARY).forEach(([ja, en]) => {
    translated = translated.split(ja).join(en);
  });

  return translated || t('mock_translation_unavailable_en_output');
}

function pseudoTranslate(
  sourceText: string,
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode
): string {
  if (sourceLanguage === targetLanguage) {
    return sourceText;
  }

  if (sourceLanguage === 'en' && targetLanguage === 'ja') {
    return pseudoTranslateEnToJa(sourceText);
  }

  if (sourceLanguage === 'ja' && targetLanguage === 'en') {
    return pseudoTranslateJaToEn(sourceText);
  }

  return `[${targetLanguage}] ${sourceText}`;
}

export function createMockTranslation(
  sourceText: string,
  preferredTargetLanguage: LanguageCode,
  sourceUrl?: string
): TranslationResult {
  const normalizedSource = truncateText(compactText(sourceText), 800);
  const sourceLanguage = detectLanguage(normalizedSource);
  const targetLanguage =
    sourceLanguage === preferredTargetLanguage
      ? sourceLanguage === 'ja'
        ? 'en'
        : 'ja'
      : preferredTargetLanguage;

  const translatedText = truncateText(
    pseudoTranslate(normalizedSource, sourceLanguage, targetLanguage),
    800
  );

  return {
    id: crypto.randomUUID(),
    sourceText: normalizedSource,
    sourceLanguage,
    targetLanguage,
    translatedText,
    createdAt: Date.now(),
    sourceUrl
  };
}

export function detectLanguageCodeFromText(text: string): LanguageCode {
  return detectLanguage(compactText(text));
}

export function translateTextWithMock(params: {
  text: string;
  targetLanguage: LanguageCode;
}): {
  sourceLanguage: LanguageCode;
  translatedText: string;
} {
  const normalizedSource = compactText(params.text);
  const sourceLanguage = detectLanguage(normalizedSource);
  const translatedText = pseudoTranslate(
    normalizedSource,
    sourceLanguage,
    params.targetLanguage
  );

  return {
    sourceLanguage,
    translatedText
  };
}
