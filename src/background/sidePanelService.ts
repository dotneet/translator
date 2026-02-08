import { DEFAULT_PANEL_TAB, setPanelTab } from '../shared/storage';
import type { PanelTab } from '../shared/types';

export async function openSidePanel(
  tabId: number,
  panelTab?: PanelTab
): Promise<void> {
  const nextPanelTab = panelTab ?? DEFAULT_PANEL_TAB;
  const openPromise = chrome.sidePanel.open({ tabId });
  void setPanelTab(nextPanelTab);
  await openPromise;
}

export async function setupActionClickBehavior(): Promise<void> {
  try {
    await chrome.sidePanel.setPanelBehavior({
      openPanelOnActionClick: true
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('[diipl] failed to set action click behavior:', message);
  }
}

export async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const tabs = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });

  return tabs[0];
}

export async function getActiveTabId(): Promise<number | undefined> {
  const activeTab = await getActiveTab();
  return activeTab?.id;
}

export async function getTabById(
  tabId: number
): Promise<chrome.tabs.Tab | undefined> {
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return undefined;
  }
}
