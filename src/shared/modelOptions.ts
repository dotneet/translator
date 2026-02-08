import type { TranslateProvider } from './types';

export const OPENAI_MODEL_OPTIONS = [
  'gpt-5.1',
  'gpt-5.2',
  'gpt-5-mini',
  'gpt-5-nano'
] as const;

export const ANTHROPIC_MODEL_OPTIONS = [
  'claude-opus-4-6',
  'claude-sonnet-4-5-20250929',
  'claude-haiku-4-5-20251001'
] as const;

export const OPENROUTER_FIXED_MODEL_OPTIONS = [
  'openai/gpt-oss-120b:nitro',
  'openai/gpt-oss-20b:nitro',
  'x-ai/grok-4.1-fast',
  'google/gemini-3-flash-preview'
] as const;

export const DEFAULT_MODEL_BY_PROVIDER: Record<TranslateProvider, string> = {
  openai: OPENAI_MODEL_OPTIONS[0],
  anthropic: ANTHROPIC_MODEL_OPTIONS[1],
  openrouter: OPENROUTER_FIXED_MODEL_OPTIONS[0]
};

export function getModelOptionsByProvider(
  provider: TranslateProvider,
  options?: {
    openRouterCustomModels?: string[];
  }
): string[] {
  if (provider === 'openai') {
    return [...OPENAI_MODEL_OPTIONS];
  }

  if (provider === 'anthropic') {
    return [...ANTHROPIC_MODEL_OPTIONS];
  }

  return getOpenRouterModelOptions(options?.openRouterCustomModels ?? []);
}

export function getOpenRouterModelOptions(customModels: string[]): string[] {
  const normalized = normalizeOpenRouterCustomModels(customModels);
  return [...OPENROUTER_FIXED_MODEL_OPTIONS, ...normalized];
}

export function normalizeOpenRouterCustomModels(models: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const model of models) {
    const value = model.trim();
    if (!value) {
      continue;
    }

    if ((OPENROUTER_FIXED_MODEL_OPTIONS as readonly string[]).includes(value)) {
      continue;
    }

    if (seen.has(value)) {
      continue;
    }

    seen.add(value);
    normalized.push(value);
  }

  return normalized;
}
