import enMessages from '../../public/_locales/en/messages.json';
import jaMessages from '../../public/_locales/ja/messages.json';
import type { UiLocale } from './types';

type ChromeMessageEntry = {
  message: string;
};

type ChromeMessageCatalog = Record<string, ChromeMessageEntry>;

const DEFAULT_UI_LOCALE: UiLocale = 'en';
const EN_MESSAGES: ChromeMessageCatalog = enMessages as ChromeMessageCatalog;
const JA_MESSAGES: ChromeMessageCatalog = jaMessages as ChromeMessageCatalog;
const MESSAGE_CATALOGS: Record<UiLocale, ChromeMessageCatalog> = {
  en: EN_MESSAGES,
  ja: JA_MESSAGES
};

export type I18nKey = keyof typeof enMessages;

export function resolveUiLocale(raw: string | null | undefined): UiLocale {
  if (!raw) {
    return DEFAULT_UI_LOCALE;
  }

  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return DEFAULT_UI_LOCALE;
  }

  const base = normalized.split(/[-_]/)[0];
  if (base === 'ja') {
    return 'ja';
  }

  return DEFAULT_UI_LOCALE;
}

export function getUiLocale(): UiLocale {
  const raw = getRawUiLanguage();
  return resolveUiLocale(raw);
}

export function t(
  key: I18nKey,
  substitutions?: Array<string | number>
): string {
  return tForLocale(key, getUiLocale(), substitutions);
}

export function tForLocale(
  key: I18nKey,
  locale: UiLocale,
  substitutions?: Array<string | number>
): string {
  const values = substitutions?.map((value) => String(value)) ?? [];
  const messageKey = String(key);
  const currentLocale = getUiLocale();

  if (locale === currentLocale) {
    try {
      if (typeof chrome !== 'undefined' && chrome.i18n?.getMessage) {
        const localized = chrome.i18n.getMessage(messageKey, values);
        if (localized) {
          return localized;
        }
      }
    } catch {
      // Ignore and fallback to local catalogs.
    }
  }

  const catalog = MESSAGE_CATALOGS[locale] ?? EN_MESSAGES;
  const fallback =
    catalog[messageKey]?.message ?? EN_MESSAGES[messageKey]?.message;
  if (!fallback) {
    return `[${messageKey}]`;
  }

  return applySubstitutions(fallback, values);
}

export function formatUiDateTime(
  value: number,
  locale: UiLocale = getUiLocale()
): string {
  const date = new Date(value);
  return date.toLocaleString(locale === 'ja' ? 'ja-JP' : 'en-US');
}

function getRawUiLanguage(): string | null {
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage) {
      return chrome.i18n.getUILanguage();
    }
  } catch {
    // Ignore and continue with navigator fallback.
  }

  if (typeof navigator !== 'undefined') {
    if (typeof navigator.language === 'string' && navigator.language) {
      return navigator.language;
    }

    if (Array.isArray(navigator.languages) && navigator.languages[0]) {
      return navigator.languages[0];
    }
  }

  return null;
}

function applySubstitutions(template: string, values: string[]): string {
  return template.replace(/\$(\d+)/g, (_, indexText) => {
    const index = Number(indexText) - 1;
    return values[index] ?? '';
  });
}
