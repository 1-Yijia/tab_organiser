import { store, addTab, removeTab, patchTab, moveTab, reorderTab, setActiveTab, addWindow, removeWindow, addGroup, removeGroup, patchGroup } from './store.js';
import { render, insertTabNode, removeTabNode, patchTabNode, setActiveTabNode, insertWindowSection, removeWindowSection, insertGroupCard, removeGroupCard, patchGroupCard } from './render.js';

export function registerListeners() {
  // ---- Tabs ----

  chrome.tabs.onCreated.addListener(tab => {
    if (tab.id === store.ownTabId || tab.incognito) return;
    addTab(tab);
    insertTabNode(tab.id);
  });

  chrome.tabs.onRemoved.addListener((tabId, { isWindowClosing }) => {
    if (isWindowClosing) return; // windows.onRemoved handles the bulk cleanup
    removeTab(tabId);
    removeTabNode(tabId);
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (tabId === store.ownTabId) return;
    patchTab(tabId, changeInfo);
    if ('groupId' in changeInfo && store.mode === 'byGroup') {
      // Membership changed — move the tab node to the correct card
      removeTabNode(tabId);
      insertTabNode(tabId);
    } else if ('pinned' in changeInfo) {
      // Pinned state change requires moving between pinned list and main grid
      render();
    } else {
      patchTabNode(tabId);
    }
  });

  chrome.tabs.onMoved.addListener((tabId, { toIndex }) => {
    reorderTab(tabId, { toIndex });
    if (store.mode !== 'byWindow') return;
    const tab = store.tabs.get(tabId);
    if (!tab) return;
    const section = document.querySelector(`.window-section[data-window-id="${tab.windowId}"]`);
    if (!section) return;
    const list = section.querySelector('.tab-list');
    const row = list.querySelector(`.tab-row[data-tab-id="${tabId}"]`);
    if (!row) return;
    row.remove();
    const rows = [...list.querySelectorAll('.tab-row')];
    const ref = rows[toIndex];
    if (ref) list.insertBefore(row, ref); else list.appendChild(row);
  });

  chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
    setActiveTab(tabId, windowId);
    setActiveTabNode(tabId, windowId);
  });

  chrome.tabs.onAttached.addListener((tabId, { newWindowId, newPosition }) => {
    moveTab(tabId, { newWindowId, newIndex: newPosition });
    render(); // cross-window move is simplest to handle with a full re-render
  });

  // onDetached is a no-op — onAttached covers the full move
  chrome.tabs.onDetached.addListener(() => {});

  chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
    removeTab(removedTabId);
    removeTabNode(removedTabId);
    chrome.tabs.get(addedTabId).then(tab => {
      if (tab.id === store.ownTabId || tab.incognito) return;
      addTab(tab);
      insertTabNode(addedTabId);
    });
  });

  // ---- Windows ----

  chrome.windows.onCreated.addListener(win => {
    if (win.incognito) return;
    addWindow(win);
    insertWindowSection(win.id);
  });

  chrome.windows.onRemoved.addListener(windowId => {
    removeWindow(windowId);
    removeWindowSection(windowId);
  });

  // ---- Tab Groups ----

  chrome.tabGroups.onCreated.addListener(group => {
    addGroup(group);
    insertGroupCard(group.id);
  });

  chrome.tabGroups.onRemoved.addListener(group => {
    removeGroup(group.id);
    removeGroupCard(group.id);
    // Tabs that were in the removed group are now ungrouped; re-render to
    // reflect them in the Ungrouped card (or create it if it didn't exist)
    if (store.mode === 'byGroup') render();
  });

  chrome.tabGroups.onUpdated.addListener(group => {
    patchGroup(group.id, { title: group.title, color: group.color, collapsed: group.collapsed });
    patchGroupCard(group.id);
  });

  chrome.tabGroups.onMoved.addListener(() => {
    if (store.mode === 'byGroup') render();
  });
}
