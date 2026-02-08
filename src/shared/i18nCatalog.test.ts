import { describe, expect, it } from 'vitest';
import enMessages from '../../public/_locales/en/messages.json';
import jaMessages from '../../public/_locales/ja/messages.json';

type CatalogEntry = {
  message: string;
};

type Catalog = Record<string, CatalogEntry>;

const enCatalog: Catalog = enMessages as Catalog;
const jaCatalog: Catalog = jaMessages as Catalog;

describe('i18n catalogs', () => {
  it('has identical key sets between en and ja', () => {
    const enKeys = Object.keys(enCatalog).sort();
    const jaKeys = Object.keys(jaCatalog).sort();

    expect(jaKeys).toEqual(enKeys);
  });

  it('has matching placeholder indexes between en and ja', () => {
    const keys = Object.keys(enCatalog);

    keys.forEach((key) => {
      const enPlaceholders = extractPlaceholderIndexes(
        enCatalog[key]?.message ?? ''
      );
      const jaPlaceholders = extractPlaceholderIndexes(
        jaCatalog[key]?.message ?? ''
      );

      expect(jaPlaceholders).toEqual(enPlaceholders);
    });
  });

  it('does not contain empty messages', () => {
    Object.entries(enCatalog).forEach(([key, value]) => {
      expect(value.message.trim(), `${key} in en is empty`).not.toBe('');
    });

    Object.entries(jaCatalog).forEach(([key, value]) => {
      expect(value.message.trim(), `${key} in ja is empty`).not.toBe('');
    });
  });
});

function extractPlaceholderIndexes(message: string): number[] {
  const matches = Array.from(message.matchAll(/\$(\d+)/g));
  const indexes = matches.map((match) => Number(match[1]));
  return Array.from(new Set(indexes)).sort((a, b) => a - b);
}
