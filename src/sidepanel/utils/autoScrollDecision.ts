import type { PanelTab } from '../../shared/types';

export const AUTO_SCROLL_RECENT_RESULT_WINDOW_MS = 60 * 1000;

interface AutoScrollDecisionOptions {
  activeTab: PanelTab;
  showResultTranslating: boolean;
  currentResultId: string | null;
  currentResultCreatedAt: number | null;
  currentResultHasTranslatedText: boolean;
  pendingAutoScroll: boolean;
  resultIdBeforeAutoScroll: string | null;
  lastAutoScrolledResultId: string | null;
  now?: number;
  recentResultWindowMs?: number;
}

export function shouldAutoScrollToResult({
  activeTab,
  showResultTranslating,
  currentResultId,
  currentResultCreatedAt,
  currentResultHasTranslatedText,
  pendingAutoScroll,
  resultIdBeforeAutoScroll,
  lastAutoScrolledResultId,
  now = Date.now(),
  recentResultWindowMs = AUTO_SCROLL_RECENT_RESULT_WINDOW_MS
}: AutoScrollDecisionOptions): boolean {
  if (activeTab !== 'translate') {
    return false;
  }

  if (
    showResultTranslating ||
    !currentResultId ||
    !currentResultHasTranslatedText
  ) {
    return false;
  }

  if (!pendingAutoScroll) {
    if (currentResultCreatedAt === null) {
      return false;
    }

    const isRecentResult = now - currentResultCreatedAt <= recentResultWindowMs;
    if (!isRecentResult) {
      return false;
    }
  }

  if (lastAutoScrolledResultId === currentResultId) {
    return false;
  }

  if (pendingAutoScroll && currentResultId === resultIdBeforeAutoScroll) {
    return false;
  }

  return true;
}
