import { useEffect } from 'react';
import type { PendingTranslation, TranslationResult } from '../../shared/types';

interface UseInputResultSyncOptions {
  pendingTranslation: PendingTranslation | null;
  currentResult: TranslationResult | null;
  setTranslateInputText: (value: string) => void;
  requestAutoScroll: (resultIdBeforeAutoScroll: string | null) => void;
}

export function useInputResultSync({
  pendingTranslation,
  currentResult,
  setTranslateInputText,
  requestAutoScroll
}: UseInputResultSyncOptions): void {
  useEffect(() => {
    if (!pendingTranslation) {
      return;
    }

    requestAutoScroll(currentResult?.id ?? null);
    setTranslateInputText(pendingTranslation.sourceText);
  }, [
    pendingTranslation,
    currentResult?.id,
    requestAutoScroll,
    setTranslateInputText
  ]);

  useEffect(() => {
    if (!currentResult || pendingTranslation) {
      return;
    }

    setTranslateInputText(currentResult.sourceText);
  }, [currentResult, pendingTranslation, setTranslateInputText]);
}
