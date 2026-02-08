import { describe, expect, it } from 'vitest';
import type { SourceLanguageResolution } from '../../shared/languages';
import { buildSourceLanguageHint } from './sourceLanguageHint';

describe('buildSourceLanguageHint', () => {
  it('returns fixed-language hint for explicit source language', () => {
    const resolution: SourceLanguageResolution = {
      language: 'en',
      reason: 'selected'
    };

    expect(buildSourceLanguageHint('en', resolution, 'ja')).toBe(
      '入力言語を 英語 に固定します。'
    );
  });

  it('returns detected-language hint when auto detection succeeds', () => {
    const resolution: SourceLanguageResolution = {
      language: 'fr',
      reason: 'detected'
    };

    expect(buildSourceLanguageHint('auto', resolution, 'ja')).toBe(
      '自動判定: フランス語 として翻訳します。'
    );
  });

  it('returns previous-language fallback hint when detection is uncertain', () => {
    const resolution: SourceLanguageResolution = {
      language: 'de',
      reason: 'fallback-previous'
    };

    expect(buildSourceLanguageHint('auto', resolution, 'ja')).toBe(
      '自動判定が不確実なため、前回の ドイツ語 を優先します。'
    );
  });

  it('returns model fallback hint when no language can be resolved', () => {
    const resolution: SourceLanguageResolution = {
      language: null,
      reason: 'fallback-model'
    };

    expect(buildSourceLanguageHint('auto', resolution, 'ja')).toBe(
      '短文などで判定が難しい場合は、翻訳モデルに言語判定を委譲します。'
    );
  });

  it('returns english hint when locale is en', () => {
    const resolution: SourceLanguageResolution = {
      language: 'en',
      reason: 'selected'
    };

    expect(buildSourceLanguageHint('en', resolution, 'en')).toBe(
      'Fix input language to English.'
    );
  });
});
