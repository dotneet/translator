import { useCallback, useEffect, useRef } from 'react';
import type { PanelTab, TranslationResult } from '../../shared/types';
import { shouldAutoScrollToResult } from '../utils/autoScrollDecision';

interface UseResultAutoScrollOptions {
  activeTab: PanelTab;
  currentResult: TranslationResult | null;
  showResultTranslating: boolean;
}

interface UseResultAutoScrollResult {
  resultCardRef: React.RefObject<HTMLElement | null>;
  requestAutoScroll: (resultIdBeforeAutoScroll: string | null) => void;
  cancelAutoScroll: () => void;
}

export function useResultAutoScroll({
  activeTab,
  currentResult,
  showResultTranslating
}: UseResultAutoScrollOptions): UseResultAutoScrollResult {
  const resultCardRef = useRef<HTMLElement | null>(null);
  const shouldAutoScrollToResultRef = useRef(false);
  const resultIdBeforeAutoScrollRef = useRef<string | null>(null);
  const lastAutoScrolledResultIdRef = useRef<string | null>(null);

  const requestAutoScroll = useCallback(
    (resultIdBeforeAutoScroll: string | null) => {
      shouldAutoScrollToResultRef.current = true;
      resultIdBeforeAutoScrollRef.current = resultIdBeforeAutoScroll;
    },
    []
  );

  const cancelAutoScroll = useCallback(() => {
    shouldAutoScrollToResultRef.current = false;
  }, []);

  useEffect(() => {
    const shouldScroll = shouldAutoScrollToResult({
      activeTab,
      showResultTranslating,
      currentResultId: currentResult?.id ?? null,
      currentResultCreatedAt: currentResult?.createdAt ?? null,
      currentResultHasTranslatedText: Boolean(
        currentResult?.translatedText.trim()
      ),
      pendingAutoScroll: shouldAutoScrollToResultRef.current,
      resultIdBeforeAutoScroll: resultIdBeforeAutoScrollRef.current,
      lastAutoScrolledResultId: lastAutoScrolledResultIdRef.current
    });

    if (!shouldScroll || !currentResult) {
      return;
    }

    const target = resultCardRef.current;
    if (!target) {
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.requestAnimationFrame(() => {
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
        inline: 'nearest'
      });
    });

    shouldAutoScrollToResultRef.current = false;
    resultIdBeforeAutoScrollRef.current = currentResult.id;
    lastAutoScrolledResultIdRef.current = currentResult.id;
  }, [activeTab, currentResult, showResultTranslating]);

  return {
    resultCardRef,
    requestAutoScroll,
    cancelAutoScroll
  };
}
