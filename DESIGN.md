# Chrome Tab Organiser — Design

A Chrome (Manifest V3) extension that renders a visual dashboard of all open tabs,
grouped by **window** or by **Chrome tab group**. The dashboard is a deliberate
destination (a dedicated tab opened from the toolbar icon), not a new-tab override.
The extension is a display + light-edit layer; Chrome owns group persistence and sync.

---

## Architecture principles (non-negotiable)

- **Do NOT override the new tab page.** New tab stays Google search.
- Dashboard is a **long-lived dedicated tab**, opened via the toolbar icon. If already
  open, focus it — never open a duplicate (resolved by **query-by-URL**, not a cached tab id).
- **Real-time listeners** drive all updates — no page reloads to refresh state.
- **Patch state on events** — touch only the affected DOM node; avoid full re-render
  (full render reserved for user-initiated mode toggle / search).
- Listeners live in the **dashboard page itself**. `chrome.tabs.*` / `chrome.windows.*` /
  `chrome.tabGroups.*` are profile-global regardless of who registers them, so a
  page-side listener sees every window/tab/group. Listeners only run while the dashboard
  is open; state is rebuilt fresh from `chrome.tabs.query({})` on each open.
- No content scripts → **no `host_permissions`**.

---

## Permissions

```
"tabs", "tabGroups", "storage"
```

> Note: there is **no `"windows"` permission**. `chrome.windows` is available by default.
> Full-profile visibility comes from the `"tabs"` permission + `chrome.tabs.query({})` /
> `chrome.windows.getAll({ populate: true })`. The earlier "windows permission" idea was a
> misdiagnosis of Tab Out's bug.

---

## View modes (mutually exclusive, toggled in header)

### By Window (vertical)
- One section per Chrome window.
- All tabs listed flat — Chrome tab groups **visually dissolved** (NEVER call ungroup;
  the underlying groups stay intact). No nested display.
- Windows auto-labelled "Window 1", "Window 2"; user can rename (P2).
- No re-enumeration when a window closes; the number is just a default name.
- Window labels stored in `chrome.storage.session` (wiped on browser close — pairs well
  with window ids, which also die on shutdown). P2 feature.

### By Group (horizontal grid)
- One card per Chrome tab group, aggregated across all windows.
- A Chrome tab group physically lives in exactly one window; the grid is just an aggregation.
- Tabs not in any group (`groupId === -1`) collected into a single "Ungrouped" card.
- Uses Chrome's native group name and color.

---

## Group card — full CRUD (P2)

| Action | Behaviour |
|---|---|
| Display | Grid of cards, Chrome group color, tab favicons + titles |
| Rename | Inline edit → `chrome.tabGroups.update()` (or `chrome.storage.session` for windows) |
| Create | "+ New Group" → modal multiselect from ungrouped tabs → `chrome.tabs.group()`. If nothing selected, create one new tab then group it (empty groups are impossible in Chrome) |
| Delete | Confirm modal: "Remove group only (tabs become ungrouped)" or "Remove group and close all tabs" |
| Move | Drag a tab **between cards** = change group membership (`tabs.group`/`tabs.ungroup`) |
| Reorder | Drag a tab **within** a card/window = position change (`tabs.move({index})`) — distinct op from move |

---

## Tab actions within a card

- Click tab → switch to it (`tabs.update({active:true})` + `windows.update({focused:true})`).
- X button → close tab (`tabs.remove`).
- Checkbox multiselect → batch close / batch move to another group (P3).

---

## Search

- Single bar at top of dashboard.
- Filters across all tabs in real time by **title or URL** (case-insensitive substring).
- **Highlight matched tabs only** — no card collapse, no hiding.

---

## Cross-window drag behaviour (resolved)

Dragging a tab from a group in Window A to Window B (in By-Window view):
the tab **leaves its group** and becomes an **individual** tab in Window B, both visually
and in reality. No cross-window grouping — this keeps the operation a clean
"separate-from-group + cross-window move".

---

## Edge cases (honored from P1)

- Exclude the dashboard's **own tab** from all views (`tabs.getCurrent()` → `ownTabId`).
- Exclude **incognito** (extension won't see it unless explicitly allowed — it won't be).
- **Pinned tabs** get their own section, rendered only if ≥1 pinned tab exists.
- Empty `favIconUrl` is common (unloaded/restored tabs); show a **placeholder icon**.
  `chrome://favicon` is gone in MV3; a `"favicon"` permission + `_favicon/` URL is a
  possible P2 polish, not needed early.
- `tabs.onUpdated` *should* include `groupId` in `changeInfo` on membership change — verify
  in the first spike; safe fallback is to re-query the single tab (`tabs.get`) on ambiguity.

---

## Storage

- `chrome.storage.session` — window rename labels only; wiped on browser close. (P2)
- Everything else (groups, names, colors) owned by Chrome natively.
- No `chrome.storage.sync` — Chrome's native tab-group sync handles cross-machine state.

---

## Cross-profile limitation (known, accepted)

`chrome.tabs.query({})` only sees the current Chrome profile. Each profile installs the
extension separately. No unified cross-profile view — a Chrome platform constraint.

---

## State model (normalized, in-memory, dashboard page)

```
store = {
  windows: Map<windowId, { id, label, tabIds: [ordered] }>
  groups:  Map<groupId,  { id, title, color, windowId, collapsed }>
  tabs:    Map<tabId,    { id, windowId, groupId, index,
                           title, url, favIconUrl, active, pinned }>
  ownTabId: number          // dashboard's own tab, excluded from views
  mode: "byWindow" | "byGroup"
  query: string             // current search text
}
```

- `groupId === -1` (`TAB_GROUP_ID_NONE`) = ungrouped.
- Views are **derived** from the store, never stored separately.

---

## Event → patch mapping (the core engine)

Each listener: **mutate store → patch only the affected DOM node.**
Mutation handlers fire the Chrome API and let the listener patch (single source of truth).

| Event | Store mutation | DOM patch |
|---|---|---|
| `tabs.onCreated` | add tab; insert into window order | insert one tab node |
| `tabs.onRemoved(id, {windowId, isWindowClosing})` | delete tab; ignore if `isWindowClosing` | remove one node |
| `tabs.onUpdated(id, changeInfo, tab)` | patch title/url/favIconUrl/pinned/status + groupId if present | update node; move to correct card if group changed |
| `tabs.onMoved(id, {fromIndex,toIndex})` | reorder within window | reorder nodes |
| `tabs.onActivated({tabId, windowId})` | clear old active, set new | toggle active class |
| `tabs.onAttached(id, {newWindowId})` | move tab to new window; drop groupId | move node to new window section |
| `tabs.onDetached` | no-op (handled by onAttached) | — |
| `tabs.onReplaced(added, removed)` | swap id key | re-key node |
| `windows.onCreated` | add window | add window section |
| `windows.onRemoved` | delete window + its tabs | remove section |
| `tabGroups.onCreated` | add group | add card |
| `tabGroups.onRemoved` | delete group; tabs → -1 | remove card; tabs fall to Ungrouped |
| `tabGroups.onUpdated(group)` | patch title/color/collapsed | update card header |
| `tabGroups.onMoved` | reorder groups | reorder cards |

---

## File / module breakdown

```
manifest.json        MV3, permissions, action, no host_permissions
background.js        service worker — ONLY action.onClicked → open/focus dashboard
dashboard.html       shell: header (mode toggle + search), #pinned, #grid
dashboard.css        layout, group colors, highlight state
src/store.js         in-memory normalized state + mutators
src/events.js        registers all chrome.* listeners → store + render
src/render.js        builds DOM, patches single nodes by id
src/main.js          bootstrap: query all → build store → initial render → wire events
```

### Bootstrap sequence (`main.js`)
1. `chrome.tabs.getCurrent()` → `ownTabId`.
2. `chrome.windows.getAll({ populate:true, windowTypes:["normal"] })` → seed windows + tabs
   (skip incognito, skip own tab).
3. `chrome.tabGroups.query({})` → seed groups.
4. Build store → one full render.
5. Register listeners.

### Service worker (`background.js`)
```
action.onClicked → query tabs for URL === runtime.getURL("dashboard.html")
   found → tabs.update(active) + windows.update(focused)
   none  → tabs.create({ url: "dashboard.html" })
```
No popup. Worker may sleep between clicks.

---

## Phased build

### Phase 1 — read-only dashboard + live state (current)
- Dashboard tab open/focus (query-by-URL), toolbar action, no popup.
- Both view modes + header toggle.
- Full live state via all listeners (the core event→patch engine).
- Click-to-switch, X-to-close (the only two mutations).
- Search highlight. Pinned section. Own-tab / incognito exclusion. Favicon placeholder.
- **Milestone order:** (a) bootstrap + full render + click/close, no listeners →
  prove full-profile visibility & actions; (b) layer the event engine on top.

### Phase 2 — CRUD + drag + rename
- Group create (modal multiselect), rename (inline → `tabGroups.update`),
  delete (confirm modal, two options).
- Window rename (`chrome.storage.session`, with "Window N" defaults).
- Drag a tab between cards (regroup) and within (reorder) — distinct ops.

### Phase 3 — search refinements + batch ops
- Checkbox multiselect on tabs.
- Batch close, batch move to another group.

---

## Delivery

- Develop/test via **Load Unpacked** (Chrome developer mode).
- Distribute to others via manual Load Unpacked initially; Chrome Web Store optional later
  ($5 one-time fee, 1–3 day review). Note: unpacked installs get a random extension id and
  a dev-mode nag; a packed `.crx` with a fixed key avoids that without the Web Store.
- Each Chrome profile installs separately.
