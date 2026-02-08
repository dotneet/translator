import { describe, expect, it } from 'vitest';
import {
  MAX_TRANSLATION_STYLE_NAME_LENGTH,
  MAX_TRANSLATION_STYLE_PROMPT_LENGTH,
  createDefaultTranslationStyleProfiles,
  resolveTranslationStylePrompt,
  resolveTranslationStyleSelection,
  sanitizeTranslationStyleProfiles
} from './translationStyles';
import type { TranslationStyleProfile } from './types';

describe('translationStyles', () => {
  it('sanitizes profiles and removes duplicate names', () => {
    const actual = sanitizeTranslationStyleProfiles([
      {
        id: 'style-1',
        name: '  Business  ',
        prompt: 'line1\r\nline2'
      },
      {
        id: 'style-2',
        name: 'business',
        prompt: 'duplicate'
      }
    ]);

    expect(actual).toEqual([
      {
        id: 'style-1',
        name: 'Business',
        prompt: 'line1\nline2'
      }
    ]);
  });

  it('returns default profiles when given invalid profiles', () => {
    const actual = sanitizeTranslationStyleProfiles([
      {
        id: 'invalid',
        name: '   ',
        prompt: 'ignored'
      }
    ]);

    expect(actual).toEqual(createDefaultTranslationStyleProfiles());
  });

  it('enforces max name/prompt length', () => {
    const actual = sanitizeTranslationStyleProfiles([
      {
        id: 'style-long',
        name: `n${'a'.repeat(MAX_TRANSLATION_STYLE_NAME_LENGTH + 10)}`,
        prompt: `p${'b'.repeat(MAX_TRANSLATION_STYLE_PROMPT_LENGTH + 10)}`
      }
    ]);

    expect(actual[0]?.name.length).toBe(MAX_TRANSLATION_STYLE_NAME_LENGTH);
    expect(actual[0]?.prompt.length).toBe(MAX_TRANSLATION_STYLE_PROMPT_LENGTH);
  });

  it('falls back style selection ids to valid ones', () => {
    const profiles: TranslationStyleProfile[] = [
      {
        id: 'style-standard',
        name: '標準',
        prompt: ''
      },
      {
        id: 'style-business',
        name: 'ビジネス',
        prompt: ''
      }
    ];

    const selection = resolveTranslationStyleSelection(
      profiles,
      'missing-default',
      'missing-sidepanel'
    );

    expect(selection.defaultTranslationStyleId).toBe('style-standard');
    expect(selection.sidepanelInputStyleId).toBe('style-standard');
  });

  it('resolves prompt by preferred style and fallback default', () => {
    const profiles: TranslationStyleProfile[] = [
      {
        id: 'style-standard',
        name: '標準',
        prompt: 'default prompt'
      },
      {
        id: 'style-business',
        name: 'ビジネス',
        prompt: 'business prompt'
      }
    ];

    expect(
      resolveTranslationStylePrompt(
        profiles,
        'style-standard',
        'style-business'
      )
    ).toBe('business prompt');
    expect(
      resolveTranslationStylePrompt(profiles, 'style-standard', 'missing-style')
    ).toBe('default prompt');
  });
});
