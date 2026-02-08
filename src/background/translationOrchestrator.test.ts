import { describe, expect, it } from 'vitest';
import { createTranslationResult } from './translationOrchestrator';

describe('createTranslationResult', () => {
  it('does not truncate long source/translated texts', () => {
    const sourceText = `  ${'a'.repeat(2000)}  `;
    const translatedText = `  ${'b'.repeat(2200)}  `;

    const result = createTranslationResult({
      sourceText,
      translatedText,
      sourceLanguage: 'en',
      targetLanguage: 'ja'
    });

    expect(result.sourceText).toBe('a'.repeat(2000));
    expect(result.translatedText).toBe('b'.repeat(2200));
    expect(result.translatedText.endsWith('...')).toBe(false);
  });

  it('preserves internal line breaks while trimming outer whitespace', () => {
    const sourceText = '\n\nline1\nline2\n\n';
    const translatedText = '\n\n訳1\n訳2\n\n';

    const result = createTranslationResult({
      sourceText,
      translatedText,
      sourceLanguage: 'en',
      targetLanguage: 'ja'
    });

    expect(result.sourceText).toBe('line1\nline2');
    expect(result.translatedText).toBe('訳1\n訳2');
  });
});
