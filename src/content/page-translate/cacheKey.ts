import type { TranslateProvider } from '../../shared/types';

export function createTranslationCacheKey(input: {
  provider: TranslateProvider;
  model: string;
  sourceLanguage: string;
  targetLanguage: string;
  text: string;
}): string {
  return `${input.provider}:${input.model}:${input.sourceLanguage}:${input.targetLanguage}:${hashText(input.text)}`;
}

export function hashText(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return (hash >>> 0).toString(16);
}
