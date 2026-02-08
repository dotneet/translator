import type { TranslateProvider } from './types';

export function getProviderLabel(provider: TranslateProvider): string {
  if (provider === 'openai') {
    return 'OpenAI';
  }

  if (provider === 'anthropic') {
    return 'Anthropic';
  }

  return 'OpenRouter';
}
