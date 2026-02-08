import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { generateObject } from 'ai';
import { z } from 'zod';
import { t } from '../shared/i18n';
import { LANGUAGE_LABELS_EN } from '../shared/languages';
import { getProviderLabel } from '../shared/providerLabel';
import { resolveTranslationStylePrompt } from '../shared/translationStyles';
import type {
  LanguageCode,
  PageTranslateSettings,
  TranslateProvider
} from '../shared/types';

interface TranslateBatchInput {
  texts: string[];
  settings: PageTranslateSettings;
  targetLanguage: LanguageCode;
  sourceLanguage?: LanguageCode;
  styleProfileId?: string;
}

export async function translateBatchWithProvider(
  input: TranslateBatchInput
): Promise<string[]> {
  if (input.texts.length === 0) {
    return [];
  }

  const model = createLanguageModel(input.settings);
  const normalizedTexts = input.texts.map((text) => text.trim());
  const stylePrompt = resolveTranslationStylePrompt(
    input.settings.translationStyleProfiles,
    input.settings.defaultTranslationStyleId,
    input.styleProfileId
  );
  const schema = createTranslationsSchema(normalizedTexts.length);

  try {
    const result = await generateObject({
      model,
      schema,
      providerOptions: createProviderOptions(input.settings),
      system: [
        'You are a professional translator.',
        'You must translate each input segment into the target language.',
        'Return exactly one translation per input segment in the same order.',
        'Do not add explanations, comments, or numbering.'
      ].join('\n'),
      prompt: [
        input.sourceLanguage
          ? `Source language: ${LANGUAGE_LABELS_EN[input.sourceLanguage]} (${input.sourceLanguage})`
          : 'Source language: Auto-detect from each input segment',
        `Target language: ${LANGUAGE_LABELS_EN[input.targetLanguage]} (${input.targetLanguage})`,
        stylePrompt
          ? `Translation style instruction: ${stylePrompt}`
          : 'Translation style instruction: Keep the output clear and natural for native readers.',
        'Input segments are JSON array strings:',
        JSON.stringify(normalizedTexts)
      ].join('\n')
    });

    return result.object.translations.map((translatedText, index) =>
      normalizeTranslatedText(translatedText, normalizedTexts[index] ?? '')
    );
  } catch (error: unknown) {
    throw normalizeProviderError(error, input.settings.provider);
  }
}

function createLanguageModel(settings: PageTranslateSettings) {
  const provider = settings.provider;
  const model = settings.modelByProvider[provider]?.trim();
  if (!model) {
    throw new Error(
      t('provider_error_model_not_set', [getProviderLabel(provider)])
    );
  }

  if (provider === 'openai') {
    const apiKey = settings.apiKeys.openai.trim();
    if (!apiKey) {
      throw new Error(t('provider_error_openai_api_key_missing'));
    }

    const openai = createOpenAI({
      apiKey
    });

    return openai(model);
  }

  if (provider === 'openrouter') {
    const apiKey = settings.apiKeys.openrouter.trim();
    if (!apiKey) {
      throw new Error(t('provider_error_openrouter_api_key_missing'));
    }

    const openrouter = createOpenRouter({
      apiKey,
      compatibility: 'strict'
    });

    return openrouter.chat(model);
  }

  const apiKey = settings.apiKeys.anthropic.trim();
  if (!apiKey) {
    throw new Error(t('provider_error_anthropic_api_key_missing'));
  }

  const anthropic = createAnthropic({
    apiKey,
    headers: {
      'anthropic-dangerous-direct-browser-access': 'true'
    }
  });

  return anthropic(model);
}

function createTranslationsSchema(expectedLength: number) {
  return z.object({
    translations: z.array(z.string()).superRefine((value, context) => {
      if (value.length !== expectedLength) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Expected ${expectedLength} translations but got ${value.length}`
        });
      }
    })
  });
}

function createProviderOptions(settings: PageTranslateSettings):
  | {
      openai: {
        reasoningEffort: PageTranslateSettings['openAIReasoningEffort'];
      };
    }
  | undefined {
  if (settings.provider !== 'openai') {
    return undefined;
  }

  return {
    openai: {
      reasoningEffort: settings.openAIReasoningEffort
    }
  };
}

function normalizeTranslatedText(
  translatedText: string,
  fallback: string
): string {
  const normalized = translatedText.trim();
  return normalized || fallback;
}

function normalizeProviderError(
  error: unknown,
  provider: TranslateProvider
): Error {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const lower = rawMessage.toLowerCase();
  const providerLabel = getProviderLabel(provider);

  if (hasPattern(lower, ['401', '403', 'unauthorized', 'invalid api key'])) {
    return new Error(t('provider_error_invalid_api_key', [providerLabel]));
  }

  if (hasPattern(lower, ['429', 'rate limit'])) {
    return new Error(t('provider_error_rate_limit', [providerLabel]));
  }

  if (
    hasPattern(lower, [
      'anthropic-dangerous-direct-browser-access',
      'cors requests must set'
    ])
  ) {
    return new Error(t('provider_error_anthropic_browser_header_missing'));
  }

  if (hasPattern(lower, ['quota', 'insufficient', 'credit'])) {
    return new Error(t('provider_error_quota_exceeded', [providerLabel]));
  }

  const compact = rawMessage.replace(/\s+/g, ' ').trim();
  const brief = compact.length > 200 ? `${compact.slice(0, 197)}...` : compact;
  return new Error(t('provider_error_generic', [providerLabel, brief]));
}

function hasPattern(target: string, patterns: string[]): boolean {
  return patterns.some((pattern) => target.includes(pattern));
}
