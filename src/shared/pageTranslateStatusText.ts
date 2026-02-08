import type { PageTranslateControlAction } from './types';

export type PageTranslateStatusPhase = 'requesting' | 'completed';

const REQUESTING_MESSAGES: Partial<Record<PageTranslateControlAction, string>> =
  {
    start: 'ページ翻訳を開始しています...',
    retranslate: '再翻訳を開始しています...'
  };

const COMPLETED_MESSAGES: Record<PageTranslateControlAction, string> = {
  start: 'ページ翻訳を開始しました。ページ上部の翻訳バーで進捗を確認できます。',
  pause: 'ページ翻訳を一時停止しました。',
  resume: 'ページ翻訳を再開しました。',
  'toggle-original': 'ページ上で原文/翻訳表示を切り替えました。',
  retranslate:
    '再翻訳を開始しました。ページ上部の翻訳バーで進捗を確認できます。',
  close: 'ページ翻訳バーを閉じました。'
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
