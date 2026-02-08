import { getModelOptionsByProvider } from '../../shared/modelOptions';
import type {
  PageTranslateSettings,
  TranslateProvider
} from '../../shared/types';

export interface ProviderModelState {
  currentProvider: TranslateProvider;
  selectedPageModel: string;
  currentModelOptions: string[];
}

export function sanitizeTranslateProvider(provider: string): TranslateProvider {
  if (provider === 'anthropic' || provider === 'openrouter') {
    return provider;
  }

  return 'openai';
}

export function resolveProviderModelState(
  pageSettings: PageTranslateSettings | null
): ProviderModelState {
  const currentProvider = pageSettings?.provider ?? 'openai';
  const currentModelDefaults = getModelOptionsByProvider(currentProvider, {
    openRouterCustomModels: pageSettings?.openRouterCustomModels ?? []
  });

  const selectedPageModel =
    pageSettings?.modelByProvider[currentProvider] ??
    currentModelDefaults[0] ??
    '';

  const currentModelOptions = selectedPageModel
    ? currentModelDefaults.includes(selectedPageModel)
      ? currentModelDefaults
      : [selectedPageModel, ...currentModelDefaults]
    : currentModelDefaults;

  return {
    currentProvider,
    selectedPageModel,
    currentModelOptions
  };
}

export function buildNextSettingsForPageModel(
  pageSettings: PageTranslateSettings,
  model: string
): PageTranslateSettings {
  return {
    ...pageSettings,
    modelByProvider: {
      ...pageSettings.modelByProvider,
      [pageSettings.provider]: model
    }
  };
}

export function buildNextSettingsForPageProvider(
  pageSettings: PageTranslateSettings,
  provider: string
): PageTranslateSettings {
  const nextProvider = sanitizeTranslateProvider(provider);
  const nextProviderModelOptions = getModelOptionsByProvider(nextProvider, {
    openRouterCustomModels: pageSettings.openRouterCustomModels
  });

  const nextModel =
    pageSettings.modelByProvider[nextProvider] ??
    nextProviderModelOptions[0] ??
    '';

  return {
    ...pageSettings,
    provider: nextProvider,
    modelByProvider: {
      ...pageSettings.modelByProvider,
      [nextProvider]: nextModel
    }
  };
}
