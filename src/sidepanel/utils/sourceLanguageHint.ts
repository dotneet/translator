import {
  getLanguageDisplayLabel,
  type SourceLanguageResolution
} from '../../shared/languages';
import type { SourceLanguageCode } from '../../shared/types';

export function buildSourceLanguageHint(
  inputSourceLanguage: SourceLanguageCode,
  sourceLanguageResolution: SourceLanguageResolution
): string {
  if (inputSourceLanguage !== 'auto') {
    return `入力言語を ${getLanguageDisplayLabel(inputSourceLanguage)} に固定します。`;
  }

  if (
    sourceLanguageResolution.reason === 'detected' &&
    sourceLanguageResolution.language
  ) {
    return `自動判定: ${getLanguageDisplayLabel(sourceLanguageResolution.language)} として翻訳します。`;
  }

  if (
    sourceLanguageResolution.reason === 'fallback-previous' &&
    sourceLanguageResolution.language
  ) {
    return `自動判定が不確実なため、前回の ${getLanguageDisplayLabel(sourceLanguageResolution.language)} を優先します。`;
  }

  return '短文などで判定が難しい場合は、翻訳モデルに言語判定を委譲します。';
}
