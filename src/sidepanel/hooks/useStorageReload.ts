import { useEffect } from 'react';

const STORAGE_KEYS_TO_WATCH = new Set([
  'diipl.currentResult',
  'diipl.pendingTranslation',
  'diipl.history',
  'diipl.panelTab',
  'diipl.settings',
  'diipl.pageTranslateSettings'
]);

export function useStorageReload(loadState: () => Promise<void>): void {
  useEffect(() => {
    const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] =
      (changes, areaName) => {
        if (areaName !== 'local') {
          return;
        }

        const hasRelevantChange = Object.keys(changes).some((key) =>
          STORAGE_KEYS_TO_WATCH.has(key)
        );

        if (hasRelevantChange) {
          void loadState();
        }
      };

    chrome.storage.onChanged.addListener(listener);

    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }, [loadState]);
}
