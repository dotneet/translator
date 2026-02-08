import {
  getLanguageDisplayLabel,
  type SourceLanguageResolution
} from '../../shared/languages';
import { getUiLocale, tForLocale } from '../../shared/i18n';
import type { SourceLanguageCode, UiLocale } from '../../shared/types';

export function buildSourceLanguageHint(
  inputSourceLanguage: SourceLanguageCode,
  sourceLanguageResolution: SourceLanguageResolution,
  uiLocale: UiLocale = getUiLocale()
): string {
  if (inputSourceLanguage !== 'auto') {
    return tForLocale('source_hint_fixed_language', uiLocale, [
      getLanguageDisplayLabel(inputSourceLanguage, uiLocale)
    ]);
  }

  if (
    sourceLanguageResolution.reason === 'detected' &&
    sourceLanguageResolution.language
  ) {
    return tForLocale('source_hint_detected_language', uiLocale, [
      getLanguageDisplayLabel(sourceLanguageResolution.language, uiLocale)
    ]);
  }

  if (
    sourceLanguageResolution.reason === 'fallback-previous' &&
    sourceLanguageResolution.language
  ) {
    return tForLocale('source_hint_fallback_previous_language', uiLocale, [
      getLanguageDisplayLabel(sourceLanguageResolution.language, uiLocale)
    ]);
  }

  return tForLocale('source_hint_fallback_model', uiLocale);
}
