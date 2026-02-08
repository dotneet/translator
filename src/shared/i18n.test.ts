import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatUiDateTime, resolveUiLocale, t, tForLocale } from './i18n';
import type { I18nKey } from './i18n';

const originalChrome = globalThis.chrome;

describe('i18n', () => {
  afterEach(() => {
    setChrome(originalChrome);
    vi.restoreAllMocks();
  });

  it('normalizes supported locale to ja', () => {
    expect(resolveUiLocale('ja-JP')).toBe('ja');
  });

  it('falls back to en for unsupported locale', () => {
    expect(resolveUiLocale('fr-FR')).toBe('en');
    expect(resolveUiLocale(undefined)).toBe('en');
  });

  it('uses chrome.i18n message when available', () => {
    setChrome({
      i18n: {
        getUILanguage: vi.fn(() => 'ja'),
        getMessage: vi.fn((key: string) => {
          if (key === 'popup_action_translate') {
            return 'Chrome Localized';
          }
          return '';
        })
      }
    } as unknown as typeof chrome);

    expect(t('popup_action_translate')).toBe('Chrome Localized');
  });

  it('falls back to catalog when chrome.i18n is unavailable', () => {
    setChrome(undefined as unknown as typeof chrome);

    expect(tForLocale('popup_action_translate', 'en')).toBe('Translate');
    expect(tForLocale('popup_action_translate', 'ja')).toBe('翻訳する');
  });

  it('returns bracketed key when key is missing', () => {
    expect(t('missing_key' as I18nKey)).toBe('[missing_key]');
  });

  it('formats datetime by locale', () => {
    const timestamp = Date.UTC(2026, 0, 1, 0, 0, 0);

    expect(formatUiDateTime(timestamp, 'en')).toContain('2026');
    expect(formatUiDateTime(timestamp, 'ja')).toContain('2026');
  });
});

function setChrome(value: typeof chrome): void {
  Object.defineProperty(globalThis, 'chrome', {
    value,
    configurable: true,
    writable: true
  });
}
