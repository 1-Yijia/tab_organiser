// Service worker — single job: open the dashboard, or focus it if already open.
// Resolved by query-by-URL (not a cached tab id) so it never goes stale or duplicates.

const DASHBOARD_URL = chrome.runtime.getURL("dashboard.html");

chrome.action.onClicked.addListener(async () => {
  const existing = await chrome.tabs.query({ url: DASHBOARD_URL });

  if (existing.length > 0) {
    const tab = existing[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId != null) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    return;
  }

  await chrome.tabs.create({ url: DASHBOARD_URL });
});
