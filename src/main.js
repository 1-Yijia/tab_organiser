import { store, addWindow, addTab, addGroup } from './store.js';
import { render, applySearch } from './render.js';
import { registerListeners } from './events.js';

function wireHeader() {
  const btnWindow = document.getElementById('mode-window');
  const btnGroup  = document.getElementById('mode-group');
  const search    = document.getElementById('search');

  function setMode(mode) {
    store.mode = mode;
    btnWindow.classList.toggle('active', mode === 'byWindow');
    btnGroup.classList.toggle('active',  mode === 'byGroup');
    render();
  }

  btnWindow.addEventListener('click', () => setMode('byWindow'));
  btnGroup.addEventListener('click',  () => setMode('byGroup'));

  search.addEventListener('input', () => {
    store.query = search.value.trim();
    applySearch();
  });

  // Reflect initial mode
  btnWindow.classList.toggle('active', store.mode === 'byWindow');
  btnGroup.classList.toggle('active',  store.mode === 'byGroup');
}

function wireTabInteractions() {
  function handleClick(e) {
    const row = e.target.closest('.tab-row');
    if (!row) return;
    const tabId = parseInt(row.dataset.tabId, 10);

    if (e.target.classList.contains('close-btn')) {
      chrome.tabs.remove(tabId);
      // Optimistic removal — the onRemoved listener will also fire and no-op
      row.remove();
      const pinnedList = document.getElementById('pinned-list');
      if (pinnedList.children.length === 0) document.getElementById('pinned').hidden = true;
      return;
    }

    const tab = store.tabs.get(tabId);
    chrome.tabs.update(tabId, { active: true });
    if (tab) chrome.windows.update(tab.windowId, { focused: true });
  }

  document.getElementById('grid').addEventListener('click', handleClick);
  document.getElementById('pinned-list').addEventListener('click', handleClick);
}

async function bootstrap() {
  // 1. Identify own tab so it can be excluded everywhere
  const ownTab = await chrome.tabs.getCurrent();
  store.ownTabId = ownTab.id;

  // 2. Seed windows + tabs
  const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
  for (const win of windows) {
    if (win.incognito) continue;
    addWindow(win);
    for (const tab of win.tabs) {
      if (tab.id === store.ownTabId || tab.incognito) continue;
      addTab(tab);
    }
  }

  // 3. Seed groups
  const groups = await chrome.tabGroups.query({});
  for (const group of groups) addGroup(group);

  // 4. Initial render
  render();

  // 5. Wire UI interactions and live listeners
  wireHeader();
  wireTabInteractions();
  registerListeners();
}

bootstrap();
