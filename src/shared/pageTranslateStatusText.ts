import type { PageTranslateControlAction } from './types';
import { t } from './i18n';

export type PageTranslateStatusPhase = 'requesting' | 'completed';

const REQUESTING_MESSAGES: Partial<Record<PageTranslateControlAction, string>> =
  {
    start: t('page_status_requesting_start'),
    retranslate: t('page_status_requesting_retranslate')
  };

const COMPLETED_MESSAGES: Record<PageTranslateControlAction, string> = {
  start: t('page_status_completed_start'),
  pause: t('page_status_completed_pause'),
  resume: t('page_status_completed_resume'),
  'toggle-original': t('page_status_completed_toggle_original'),
  retranslate: t('page_status_completed_retranslate'),
  close: t('page_status_completed_close')
};

export function getPageTranslateStatusText(
  action: PageTranslateControlAction,
  phase: PageTranslateStatusPhase
): string | null {
  if (phase === 'requesting') {
    return REQUESTING_MESSAGES[action] ?? null;
  }

  return COMPLETED_MESSAGES[action] ?? null;
}
