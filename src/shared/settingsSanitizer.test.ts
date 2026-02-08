import { describe, expect, it } from 'vitest';
import {
  sanitizeExtensionSettings,
  sanitizePageTranslateSettings
} from './settingsSanitizer';
import { createDefaultTranslationStyleProfiles } from './translationStyles';
import type {
  ExtensionSettings,
  PageTranslateSettings,
  TargetLanguageCode
} from './types';

const defaultExtensionSettings: ExtensionSettings = {
  targetLanguage: 'ja',
  saveHistory: true,
  excludedDomains: []
};

const defaultPageSettings: PageTranslateSettings = {
  enabled: false,
  autoTranslateLanguages: ['en'],
  excludedHosts: [],
  defaultTargetLang: 'ja',
  provider: 'openai',
  modelByProvider: {
    openai: 'gpt-5.1',
    anthropic: 'claude-sonnet-4-5-20250929',
    openrouter: 'openai/gpt-oss-120b:nitro'
  },
  openRouterCustomModels: [],
  apiKeys: {
    openai: '',
    anthropic: '',
    openrouter: ''
  },
  openAIReasoningEffort: 'medium',
  translationStyleProfiles: createDefaultTranslationStyleProfiles(),
  defaultTranslationStyleId: 'style-standard',
  sidepanelInputStyleId: 'style-standard'
};

describe('sanitizeExtensionSettings', () => {
  it('deduplicates and normalizes excluded domains', () => {
    const input: ExtensionSettings = {
      targetLanguage: 'en',
      saveHistory: true,
      excludedDomains: [' Example.COM ', 'example.com', '  ', 'Sub.Example.com']
    };

    const actual = sanitizeExtensionSettings(input, defaultExtensionSettings);

    expect(actual.targetLanguage).toBe('en');
    expect(actual.excludedDomains).toEqual(['example.com', 'sub.example.com']);
  });

  it('falls back to default target language when invalid', () => {
    const input: ExtensionSettings = {
      targetLanguage: 'invalid' as TargetLanguageCode,
      saveHistory: false,
      excludedDomains: []
    };

    const actual = sanitizeExtensionSettings(input, defaultExtensionSettings);

    expect(actual.targetLanguage).toBe('ja');
  });
});

describe('sanitizePageTranslateSettings', () => {
  it('normalizes invalid provider/model/api/style settings and keeps defaults', () => {
    const input: PageTranslateSettings = {
      ...defaultPageSettings,
      provider: 'invalid' as PageTranslateSettings['provider'],
      modelByProvider: {
        openai: '  ',
        anthropic: ' custom-anthropic ',
        openrouter: ''
      },
      apiKeys: {
        openai: '  sk-openai  ',
        anthropic: '   ',
        openrouter: ' sk-or '
      },
      openAIReasoningEffort:
        'invalid' as PageTranslateSettings['openAIReasoningEffort'],
      translationStyleProfiles: [
        {
          id: 'custom-business',
          name: '  ビジネス  ',
          prompt: 'line1\r\nline2'
        },
        {
          id: 'custom-business',
          name: 'ビジネス',
          prompt: 'duplicate'
        }
      ],
      defaultTranslationStyleId: 'not-found',
      sidepanelInputStyleId: 'not-found'
    };

    const actual = sanitizePageTranslateSettings(input, defaultPageSettings);

    expect(actual.provider).toBe('openai');
    expect(actual.modelByProvider.openai).toBe(
      defaultPageSettings.modelByProvider.openai
    );
    expect(actual.modelByProvider.anthropic).toBe('custom-anthropic');
    expect(actual.modelByProvider.openrouter).toBe(
      defaultPageSettings.modelByProvider.openrouter
    );
    expect(actual.apiKeys).toEqual({
      openai: 'sk-openai',
      anthropic: '',
      openrouter: 'sk-or'
    });
    expect(actual.openAIReasoningEffort).toBe('medium');
    expect(actual.translationStyleProfiles).toEqual([
      {
        id: 'custom-business',
        name: 'ビジネス',
        prompt: 'line1\nline2'
      }
    ]);
    expect(actual.defaultTranslationStyleId).toBe('custom-business');
    expect(actual.sidepanelInputStyleId).toBe('custom-business');
  });

  it('deduplicates openrouter custom models and excludes fixed models', () => {
    const input: PageTranslateSettings = {
      ...defaultPageSettings,
      openRouterCustomModels: [
        ' custom/model ',
        'custom/model',
        'openai/gpt-oss-120b:nitro',
        ''
      ]
    };

    const actual = sanitizePageTranslateSettings(input, defaultPageSettings);

    expect(actual.openRouterCustomModels).toEqual(['custom/model']);
  });

  it('falls back to default profiles when profiles are missing and ignores legacy prompt field', () => {
    const legacyInput = {
      ...defaultPageSettings,
      translationStyleProfiles: undefined,
      defaultTranslationStyleId: '',
      sidepanelInputStyleId: '',
      translationStylePrompt: 'legacy prompt'
    } as unknown as PageTranslateSettings;

    const actual = sanitizePageTranslateSettings(
      legacyInput,
      defaultPageSettings
    );

    expect(actual.translationStyleProfiles).toEqual(
      createDefaultTranslationStyleProfiles()
    );
    expect(actual.defaultTranslationStyleId).toBe(
      actual.translationStyleProfiles[0]?.id
    );
    expect(actual.sidepanelInputStyleId).toBe(actual.defaultTranslationStyleId);
    expect(
      actual.translationStyleProfiles.some(
        (style) => style.prompt === 'legacy prompt'
      )
    ).toBe(false);
  });
});
