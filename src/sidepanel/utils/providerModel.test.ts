import { describe, expect, it } from 'vitest';
import type { PageTranslateSettings } from '../../shared/types';
import { createDefaultTranslationStyleProfiles } from '../../shared/translationStyles';
import {
  buildNextSettingsForPageModel,
  buildNextSettingsForPageProvider,
  resolveProviderModelState
} from './providerModel';

const baseSettings: PageTranslateSettings = {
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
  openRouterCustomModels: ['custom/openrouter-model'],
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

describe('providerModel utils', () => {
  it('keeps unknown selected model at the head of options', () => {
    const state = resolveProviderModelState({
      ...baseSettings,
      modelByProvider: {
        ...baseSettings.modelByProvider,
        openai: 'custom-openai-model'
      }
    });

    expect(state.currentProvider).toBe('openai');
    expect(state.selectedPageModel).toBe('custom-openai-model');
    expect(state.currentModelOptions[0]).toBe('custom-openai-model');
    expect(state.currentModelOptions).toContain('gpt-5.1');
  });

  it('fills model for provider change using existing provider model when available', () => {
    const next = buildNextSettingsForPageProvider(baseSettings, 'openrouter');

    expect(next.provider).toBe('openrouter');
    expect(next.modelByProvider.openrouter).toBe('openai/gpt-oss-120b:nitro');
  });

  it('falls back to openai when provider string is invalid', () => {
    const next = buildNextSettingsForPageProvider(
      baseSettings,
      'invalid-provider'
    );

    expect(next.provider).toBe('openai');
    expect(next.modelByProvider.openai).toBe('gpt-5.1');
  });

  it('updates selected model for current provider only', () => {
    const next = buildNextSettingsForPageModel(baseSettings, 'gpt-5.2');

    expect(next.modelByProvider.openai).toBe('gpt-5.2');
    expect(next.modelByProvider.anthropic).toBe(
      baseSettings.modelByProvider.anthropic
    );
  });
});
