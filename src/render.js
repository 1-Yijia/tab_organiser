import { store } from './store.js';

const PLACEHOLDER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' rx='3' fill='%23dadce0'/%3E%3C/svg%3E";

function tabMatches(tab) {
  if (!store.query) return true;
  const q = store.query.toLowerCase();
  return (tab.title || '').toLowerCase().includes(q) || (tab.url || '').toLowerCase().includes(q);
}

function makeTabRow(tab) {
  const row = document.createElement('div');
  row.className = 'tab-row';
  row.dataset.tabId = String(tab.id);
  if (tab.active) row.classList.add('active');
  if (store.query && !tabMatches(tab)) row.classList.add('dimmed');

  const img = document.createElement('img');
  img.className = 'favicon';
  img.width = 16;
  img.height = 16;
  img.src = tab.favIconUrl || PLACEHOLDER;
  img.addEventListener('error', () => { img.src = PLACEHOLDER; });

  const titleEl = document.createElement('span');
  titleEl.className = 'tab-title';
  titleEl.textContent = tab.title || tab.url || '(untitled)';

  const closeBtn = document.createElement('button');
  closeBtn.className = 'close-btn';
  closeBtn.setAttribute('aria-label', 'Close tab');
  closeBtn.textContent = '×';

  row.append(img, titleEl, closeBtn);
  return row;
}

function makeWindowSection(win) {
  const section = document.createElement('section');
  section.className = 'window-section';
  section.dataset.windowId = String(win.id);

  const heading = document.createElement('h2');
  heading.className = 'section-heading';
  heading.textContent = win.label;

  const list = document.createElement('div');
  list.className = 'tab-list';

  for (const tabId of win.tabIds) {
    const tab = store.tabs.get(tabId);
    if (!tab || tab.pinned) continue;
    list.appendChild(makeTabRow(tab));
  }

  section.append(heading, list);
  return section;
}

function makeGroupCard(group) {
  const card = document.createElement('div');
  card.className = `group-card group-${group.color}`;
  card.dataset.groupId = String(group.id);

  const header = document.createElement('div');
  header.className = 'card-header';
  const nameEl = document.createElement('span');
  nameEl.className = 'group-name';
  nameEl.textContent = group.title || '(unnamed)';
  header.appendChild(nameEl);

  const list = document.createElement('div');
  list.className = 'tab-list';

  for (const tab of store.tabs.values()) {
    if (tab.groupId === group.id && !tab.pinned && tab.id !== store.ownTabId) {
      list.appendChild(makeTabRow(tab));
    }
  }

  card.append(header, list);
  return card;
}

function makeUngroupedCard() {
  const card = document.createElement('div');
  card.className = 'group-card group-ungrouped';
  card.dataset.groupId = '-1';

  const header = document.createElement('div');
  header.className = 'card-header';
  const nameEl = document.createElement('span');
  nameEl.className = 'group-name';
  nameEl.textContent = 'Ungrouped';
  header.appendChild(nameEl);

  const list = document.createElement('div');
  list.className = 'tab-list';

  for (const tab of store.tabs.values()) {
    if (tab.groupId === -1 && !tab.pinned && tab.id !== store.ownTabId) {
      list.appendChild(makeTabRow(tab));
    }
  }

  card.append(header, list);
  return card;
}

// ---- Full render ----

export function render() {
  const grid = document.getElementById('grid');
  const pinnedList = document.getElementById('pinned-list');
  const pinnedSection = document.getElementById('pinned');

  grid.innerHTML = '';
  pinnedList.innerHTML = '';

  grid.classList.toggle('by-group', store.mode === 'byGroup');

  // Pinned tabs (mode-independent)
  const pinnedTabs = [...store.tabs.values()].filter(t => t.pinned && t.id !== store.ownTabId);
  pinnedSection.hidden = pinnedTabs.length === 0;
  for (const tab of pinnedTabs) pinnedList.appendChild(makeTabRow(tab));

  if (store.mode === 'byWindow') {
    for (const win of store.windows.values()) {
      grid.appendChild(makeWindowSection(win));
    }
  } else {
    for (const group of store.groups.values()) {
      grid.appendChild(makeGroupCard(group));
    }
    const hasUngrouped = [...store.tabs.values()].some(
      t => t.groupId === -1 && !t.pinned && t.id !== store.ownTabId
    );
    if (hasUngrouped) grid.appendChild(makeUngroupedCard());
  }
}

// ---- Patch helpers (used by events.js) ----

export function insertTabNode(tabId) {
  const tab = store.tabs.get(tabId);
  if (!tab || tab.id === store.ownTabId) return;

  if (tab.pinned) {
    document.getElementById('pinned-list').appendChild(makeTabRow(tab));
    document.getElementById('pinned').hidden = false;
    return;
  }

  if (store.mode === 'byWindow') {
    const section = document.querySelector(`.window-section[data-window-id="${tab.windowId}"]`);
    if (!section) return;
    const list = section.querySelector('.tab-list');
    const win = store.windows.get(tab.windowId);
    if (!win) return;
    const posInWindow = win.tabIds.indexOf(tabId);
    const rows = [...list.querySelectorAll('.tab-row')];
    const newRow = makeTabRow(tab);
    const ref = rows[posInWindow];
    if (ref) list.insertBefore(newRow, ref); else list.appendChild(newRow);
  } else {
    const cardId = tab.groupId === -1 ? '-1' : String(tab.groupId);
    const card = document.querySelector(`.group-card[data-group-id="${cardId}"]`);
    if (card) {
      card.querySelector('.tab-list').appendChild(makeTabRow(tab));
    } else if (tab.groupId === -1) {
      document.getElementById('grid').appendChild(makeUngroupedCard());
    }
  }
}

export function removeTabNode(tabId) {
  document.querySelector(`.tab-row[data-tab-id="${tabId}"]`)?.remove();

  const pinnedList = document.getElementById('pinned-list');
  if (pinnedList.children.length === 0) document.getElementById('pinned').hidden = true;

  if (store.mode === 'byGroup') {
    const ungrouped = document.querySelector('.group-card[data-group-id="-1"]');
    if (ungrouped && ungrouped.querySelector('.tab-list').children.length === 0) ungrouped.remove();
  }
}

export function patchTabNode(tabId) {
  const row = document.querySelector(`.tab-row[data-tab-id="${tabId}"]`);
  const tab = store.tabs.get(tabId);
  if (!row || !tab) return;

  row.classList.toggle('active', tab.active);
  row.classList.toggle('dimmed', !!(store.query && !tabMatches(tab)));

  const img = row.querySelector('.favicon');
  if (img) img.src = tab.favIconUrl || PLACEHOLDER;

  const titleEl = row.querySelector('.tab-title');
  if (titleEl) titleEl.textContent = tab.title || tab.url || '(untitled)';
}

export function setActiveTabNode(tabId, windowId) {
  for (const row of document.querySelectorAll('.tab-row')) {
    const id = parseInt(row.dataset.tabId, 10);
    const tab = store.tabs.get(id);
    if (tab && tab.windowId === windowId) row.classList.remove('active');
  }
  document.querySelector(`.tab-row[data-tab-id="${tabId}"]`)?.classList.add('active');
}

export function insertWindowSection(windowId) {
  if (store.mode !== 'byWindow') return;
  const win = store.windows.get(windowId);
  if (win) document.getElementById('grid').appendChild(makeWindowSection(win));
}

export function removeWindowSection(windowId) {
  document.querySelector(`.window-section[data-window-id="${windowId}"]`)?.remove();
}

export function insertGroupCard(groupId) {
  if (store.mode !== 'byGroup') return;
  const group = store.groups.get(groupId);
  if (!group) return;
  // Insert before ungrouped card if it exists
  const grid = document.getElementById('grid');
  const ungrouped = grid.querySelector('.group-card[data-group-id="-1"]');
  const card = makeGroupCard(group);
  if (ungrouped) grid.insertBefore(card, ungrouped); else grid.appendChild(card);
}

export function removeGroupCard(groupId) {
  document.querySelector(`.group-card[data-group-id="${groupId}"]`)?.remove();
}

export function patchGroupCard(groupId) {
  const card = document.querySelector(`.group-card[data-group-id="${groupId}"]`);
  const group = store.groups.get(groupId);
  if (!card || !group) return;
  card.className = `group-card group-${group.color}`;
  const nameEl = card.querySelector('.group-name');
  if (nameEl) nameEl.textContent = group.title || '(unnamed)';
}

export function applySearch() {
  for (const row of document.querySelectorAll('.tab-row')) {
    const tab = store.tabs.get(parseInt(row.dataset.tabId, 10));
    if (tab) row.classList.toggle('dimmed', !!(store.query && !tabMatches(tab)));
  }
}
