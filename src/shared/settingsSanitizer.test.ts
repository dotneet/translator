import { describe, expect, it } from 'vitest';
import {
  sanitizeExtensionSettings,
  sanitizePageTranslateSettings
} from './settingsSanitizer';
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
  translationStylePrompt: ''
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
  it('normalizes invalid provider/model/api/prompt and keeps defaults', () => {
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
      translationStylePrompt: 'line1\r\nline2'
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
    expect(actual.translationStylePrompt).toBe('line1\nline2');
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
});
