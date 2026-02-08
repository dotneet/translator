import type { TranslationStyleProfile } from './types';

export const MAX_TRANSLATION_STYLE_PROFILES = 20;
export const MAX_TRANSLATION_STYLE_NAME_LENGTH = 40;
export const MAX_TRANSLATION_STYLE_PROMPT_LENGTH = 2000;

const DEFAULT_TRANSLATION_STYLE_PRESETS: ReadonlyArray<TranslationStyleProfile> =
  [
    {
      id: 'style-standard',
      name: '標準',
      prompt:
        'Keep the translation natural and neutral for a broad general audience.'
    },
    {
      id: 'style-business',
      name: 'ビジネス',
      prompt:
        'Use a polite and professional tone suitable for business communication.'
    },
    {
      id: 'style-casual',
      name: 'カジュアル',
      prompt:
        'Use a friendly and conversational tone while preserving the original meaning.'
    }
  ];

export interface TranslationStyleSelection {
  defaultTranslationStyleId: string;
  sidepanelInputStyleId: string;
}

export function createDefaultTranslationStyleProfiles(): TranslationStyleProfile[] {
  return DEFAULT_TRANSLATION_STYLE_PRESETS.map((profile) => ({
    ...profile
  }));
}

export function sanitizeTranslationStyleName(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.replace(/\r\n/g, '\n').trim();
  return normalized.length <= MAX_TRANSLATION_STYLE_NAME_LENGTH
    ? normalized
    : normalized.slice(0, MAX_TRANSLATION_STYLE_NAME_LENGTH);
}

export function sanitizeTranslationStylePrompt(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.replace(/\r\n/g, '\n').trim();
  return normalized.length <= MAX_TRANSLATION_STYLE_PROMPT_LENGTH
    ? normalized
    : normalized.slice(0, MAX_TRANSLATION_STYLE_PROMPT_LENGTH);
}

export function sanitizeTranslationStyleProfiles(
  value: unknown,
  fallbackProfiles: TranslationStyleProfile[] = createDefaultTranslationStyleProfiles()
): TranslationStyleProfile[] {
  const sanitized = sanitizeProfiles(Array.isArray(value) ? value : []);
  if (sanitized.length > 0) {
    return sanitized;
  }

  const fallbackSanitized = sanitizeProfiles(fallbackProfiles);
  if (fallbackSanitized.length > 0) {
    return fallbackSanitized;
  }

  return createDefaultTranslationStyleProfiles();
}

export function resolveTranslationStyleSelection(
  profiles: TranslationStyleProfile[],
  preferredDefaultId: string,
  preferredSidepanelId: string
): TranslationStyleSelection {
  const ids = profiles.map((profile) => profile.id);
  const firstId = ids[0] ?? '';
  const idSet = new Set(ids);

  const defaultTranslationStyleId = idSet.has(preferredDefaultId)
    ? preferredDefaultId
    : firstId;
  const sidepanelInputStyleId = idSet.has(preferredSidepanelId)
    ? preferredSidepanelId
    : defaultTranslationStyleId;

  return {
    defaultTranslationStyleId,
    sidepanelInputStyleId
  };
}

export function resolveTranslationStylePrompt(
  profiles: TranslationStyleProfile[],
  defaultStyleId: string,
  preferredStyleId?: string
): string {
  const style = resolveTranslationStyleProfile(
    profiles,
    defaultStyleId,
    preferredStyleId
  );
  return style.prompt.trim();
}

function resolveTranslationStyleProfile(
  profiles: TranslationStyleProfile[],
  defaultStyleId: string,
  preferredStyleId?: string
): TranslationStyleProfile {
  const fallback = profiles[0] ??
    createDefaultTranslationStyleProfiles()[0] ?? {
      id: 'style-fallback',
      name: '標準',
      prompt: ''
    };

  if (preferredStyleId) {
    const matched = profiles.find((profile) => profile.id === preferredStyleId);
    if (matched) {
      return matched;
    }
  }

  const defaultStyle = profiles.find(
    (profile) => profile.id === defaultStyleId
  );
  return defaultStyle ?? fallback;
}

function sanitizeProfiles(value: unknown[]): TranslationStyleProfile[] {
  const sanitized: TranslationStyleProfile[] = [];
  const usedNameKeys = new Set<string>();
  const usedIds = new Set<string>();

  for (const candidate of value) {
    if (sanitized.length >= MAX_TRANSLATION_STYLE_PROFILES) {
      break;
    }

    if (!candidate || typeof candidate !== 'object') {
      continue;
    }

    const raw = candidate as Partial<TranslationStyleProfile>;
    const name = sanitizeTranslationStyleName(raw.name);
    if (!name) {
      continue;
    }

    const nameKey = name.toLowerCase();
    if (usedNameKeys.has(nameKey)) {
      continue;
    }

    const prompt = sanitizeTranslationStylePrompt(raw.prompt);
    const baseId = sanitizeStyleId(raw.id) || `style-${sanitized.length + 1}`;
    const id = createUniqueId(baseId, usedIds);

    usedNameKeys.add(nameKey);
    usedIds.add(id);
    sanitized.push({
      id,
      name,
      prompt
    });
  }

  return sanitized;
}

function sanitizeStyleId(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function createUniqueId(baseId: string, usedIds: Set<string>): string {
  if (!usedIds.has(baseId)) {
    return baseId;
  }

  let suffix = 2;
  while (usedIds.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }

  return `${baseId}-${suffix}`;
}
