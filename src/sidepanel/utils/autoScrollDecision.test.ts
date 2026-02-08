import { describe, expect, it } from 'vitest';
import {
  AUTO_SCROLL_RECENT_RESULT_WINDOW_MS,
  shouldAutoScrollToResult
} from './autoScrollDecision';

describe('shouldAutoScrollToResult', () => {
  it('prevents auto-scroll while translating is in progress', () => {
    const result = shouldAutoScrollToResult({
      activeTab: 'translate',
      showResultTranslating: true,
      currentResultId: 'r1',
      currentResultCreatedAt: Date.now(),
      currentResultHasTranslatedText: true,
      pendingAutoScroll: true,
      resultIdBeforeAutoScroll: null,
      lastAutoScrolledResultId: null
    });

    expect(result).toBe(false);
  });

  it('prevents duplicate auto-scroll for already-scrolled result', () => {
    const result = shouldAutoScrollToResult({
      activeTab: 'translate',
      showResultTranslating: false,
      currentResultId: 'r1',
      currentResultCreatedAt: Date.now(),
      currentResultHasTranslatedText: true,
      pendingAutoScroll: true,
      resultIdBeforeAutoScroll: null,
      lastAutoScrolledResultId: 'r1'
    });

    expect(result).toBe(false);
  });

  it('prevents scroll when pending intent points to same result id', () => {
    const result = shouldAutoScrollToResult({
      activeTab: 'translate',
      showResultTranslating: false,
      currentResultId: 'same-id',
      currentResultCreatedAt: Date.now(),
      currentResultHasTranslatedText: true,
      pendingAutoScroll: true,
      resultIdBeforeAutoScroll: 'same-id',
      lastAutoScrolledResultId: null
    });

    expect(result).toBe(false);
  });

  it('allows recent result even without pending intent', () => {
    const now = 1_000_000;
    const result = shouldAutoScrollToResult({
      activeTab: 'translate',
      showResultTranslating: false,
      currentResultId: 'recent-result',
      currentResultCreatedAt: now - AUTO_SCROLL_RECENT_RESULT_WINDOW_MS + 1,
      currentResultHasTranslatedText: true,
      pendingAutoScroll: false,
      resultIdBeforeAutoScroll: null,
      lastAutoScrolledResultId: null,
      now
    });

    expect(result).toBe(true);
  });

  it('prevents stale result when there is no pending intent', () => {
    const now = 1_000_000;
    const result = shouldAutoScrollToResult({
      activeTab: 'translate',
      showResultTranslating: false,
      currentResultId: 'stale-result',
      currentResultCreatedAt: now - AUTO_SCROLL_RECENT_RESULT_WINDOW_MS - 1,
      currentResultHasTranslatedText: true,
      pendingAutoScroll: false,
      resultIdBeforeAutoScroll: null,
      lastAutoScrolledResultId: null,
      now
    });

    expect(result).toBe(false);
  });
});
