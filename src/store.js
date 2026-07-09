export const store = {
  windows: new Map(), // windowId → { id, label, tabIds: [] }
  groups:  new Map(), // groupId  → { id, title, color, windowId, collapsed }
  tabs:    new Map(), // tabId    → { id, windowId, groupId, index, title, url, favIconUrl, active, pinned }
  ownTabId: null,
  mode: 'byWindow',   // 'byWindow' | 'byGroup'
  query: '',
};

export function addWindow({ id }) {
  if (store.windows.has(id)) return;
  store.windows.set(id, { id, label: `Window ${store.windows.size + 1}`, tabIds: [] });
}

export function removeWindow(windowId) {
  const win = store.windows.get(windowId);
  if (!win) return;
  for (const tabId of win.tabIds) store.tabs.delete(tabId);
  store.windows.delete(windowId);
}

export function addTab(tab) {
  const { id, windowId, index, title, url, favIconUrl, active, pinned } = tab;
  const groupId = tab.groupId ?? -1;
  store.tabs.set(id, { id, windowId, groupId, index, title, url, favIconUrl, active, pinned });
  const win = store.windows.get(windowId);
  if (win && !win.tabIds.includes(id)) {
    win.tabIds.splice(index, 0, id);
  }
}

export function removeTab(tabId) {
  const tab = store.tabs.get(tabId);
  if (!tab) return;
  const win = store.windows.get(tab.windowId);
  if (win) win.tabIds = win.tabIds.filter(id => id !== tabId);
  store.tabs.delete(tabId);
}

export function patchTab(tabId, changes) {
  const tab = store.tabs.get(tabId);
  if (tab) Object.assign(tab, changes);
}

export function moveTab(tabId, { newWindowId, newIndex }) {
  const tab = store.tabs.get(tabId);
  if (!tab) return;
  const oldWin = store.windows.get(tab.windowId);
  if (oldWin) oldWin.tabIds = oldWin.tabIds.filter(id => id !== tabId);
  tab.windowId = newWindowId;
  tab.index = newIndex;
  tab.groupId = -1; // cross-window move dissolves group membership
  const newWin = store.windows.get(newWindowId);
  if (newWin) newWin.tabIds.splice(newIndex, 0, tabId);
}

export function reorderTab(tabId, { toIndex }) {
  const tab = store.tabs.get(tabId);
  if (!tab) return;
  const win = store.windows.get(tab.windowId);
  if (!win) return;
  win.tabIds = win.tabIds.filter(id => id !== tabId);
  win.tabIds.splice(toIndex, 0, tabId);
  tab.index = toIndex;
}

export function setActiveTab(tabId, windowId) {
  for (const tab of store.tabs.values()) {
    if (tab.windowId === windowId) tab.active = false;
  }
  const tab = store.tabs.get(tabId);
  if (tab) tab.active = true;
}

export function addGroup(group) {
  const { id, title, color, windowId, collapsed } = group;
  store.groups.set(id, { id, title: title ?? '', color: color ?? 'grey', windowId, collapsed: collapsed ?? false });
}

export function removeGroup(groupId) {
  store.groups.delete(groupId);
  for (const tab of store.tabs.values()) {
    if (tab.groupId === groupId) tab.groupId = -1;
  }
}

export function patchGroup(groupId, changes) {
  const group = store.groups.get(groupId);
  if (group) Object.assign(group, changes);
}
