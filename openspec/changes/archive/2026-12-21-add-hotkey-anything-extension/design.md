# Design

## Context

The repository has no code yet; this change creates the extension from scratch. The motivation is in proposal.md (Why), and the required behavior is in `specs/element-binding`, `specs/hotkey-activation` and `specs/binding-management`.

These platform constraints shape the design:
- Manifest V3: the background is a service worker that can stop at any time, so it cannot hold state in memory.
- The popup closes as soon as the user clicks the page, so pick mode and key capture cannot run in the popup.
- `chrome.storage.sync` allows about 100 KB in total, 8 KB per item and 512 items.
- Extensions cannot run on `chrome://` pages, the Chrome Web Store or other extensions' pages.

## Goals / Non-Goals

**Goals:**
- Bindings work on page load with no popup interaction and add very little cost to each page.
- Finding the element again works on typical modern sites that re-render content (React, Vue and similar).
- The extension's on-page UI does not break page styles, and page styles do not break it.

**Non-Goals:**
- Same-origin iframes: the content script runs in the top frame only (`all_frames: false`) for now.
- Elements inside shadow roots: open shadow roots are out of scope for the first version and closed ones are not possible.
- Rebinding the pick-mode shortcut inside the extension: users change it at `chrome://extensions/shortcuts`.

## Decisions

### 1. Project layout and build: TypeScript + Vite with a CRX plugin
Source files are `src/content/`, `src/background/`, `src/popup/` and `src/shared/`. The build tool is Vite with `@crxjs/vite-plugin`, which writes the manifest and bundles each entry point.
- *Alternatives:* plain esbuild scripts are smaller but need hand-written manifest and reload wiring; Plasmo is more opinionated than this small extension needs.

### 2. The content script is declared in the manifest for `<all_urls>`, not injected on demand
The spec requires bindings to be active without opening the popup. A declared content script (`run_at: document_idle`) is the only way to have it present on every page. On load it reads `site:<hostname>` from storage. If the site has no bindings, it registers no key listener, so most pages pay almost nothing.
- *Alternative:* `activeTab` + `scripting.executeScript` only when the user acts. That needs fewer permissions, but bindings would not work on a fresh visit, so it fails the spec.

### 3. Pick mode and key capture run entirely in the content script
The popup and the extension shortcut (`commands` entry `start-pick`, suggested default `Alt+Shift+K`) only send a `{type: "startPick", rebindId?}` message to the tab. The background worker relays the command message. The content script owns the whole flow: highlight, select, capture, validate, save. Saving writes to storage directly, because content scripts can use `chrome.storage`.
- Pick mode adds capture-phase listeners on `window` for `pointerdown`, `mousedown`, `mouseup` and `click`, which call `preventDefault()` and `stopImmediatePropagation()`. That is how the picked click never reaches the page. `pointermove` updates the highlight.
- *Alternative:* running capture in the popup. This is impossible, because the popup closes when the user clicks the page.

### 4. On-page UI lives in a closed shadow root
The highlight box, hint bar, key-capture prompt and toasts are drawn in one fixed-position host element with a closed shadow root and the highest `z-index`, using `pointer-events: none` except on the prompt's buttons. The highlight is an absolutely positioned box sized from `getBoundingClientRect()`, not an outline on the target, so the page layout is not touched and page CSS cannot hide it.

### 5. Key combo model: physical `code` plus modifiers
A combination is stored as `{code, ctrl, alt, shift, meta}`, for example `{code:"KeyN", alt:true}`, and is matched on `KeyboardEvent.code`.
- Why `code` and not `key`: on macOS, Alt+N produces `key === "˜"`, and `key` also changes with Shift and keyboard layout. `code` stays the same.
- The label shown to the user is built from `code` (`KeyN` → `N`, `Digit1` → `1`), with platform names for modifiers (⌥/⌘ on macOS).
- A static deny-list in `src/shared/keys.ts` covers the reserved combinations: Escape, Tab, Enter, Ctrl/Cmd + T, W, N, Shift+N, Shift+T, Q, Tab, and so on. Modifier-only presses are ignored during capture.
- *Alternative:* matching on `key`. It breaks on macOS Alt combinations and on non-US layouts.

### 6. Element locator: several strategies, tried in order
At save time the extension records a `Locator`:
```
{ id?, testId?, testIdAttr?, role?, accessibleName?, text?, tag, cssPath, structuralPath?, dupIndex?, dupCount? }
```
- `testId` is the first of `data-testid`, `data-test` or `data-qa`, and `testIdAttr` says which.
- `cssPath` is a short selector made unique at save time. Classes that look auto-generated (hash-like, e.g. `css-1x2y3z`) are left out, and so are state classes a page adds temporarily (`is-*`, `has-*`, `hover`, `active`, `focus`, `selected`, `open`…), because they may be present only while the user points at the element.
- `structuralPath` is the same kind of selector built without any ids. A single sample cannot prove an id is stable: some widgets regenerate ids on every load, and an id with few digits (`bmcxzj`) passes the "looks generated" check. The id-free path is the fallback for that case.
- `dupIndex`/`dupCount`: when the element's role + name (or its text) matches several visible elements, these record its position among them (e.g. the 2nd of 2 "Realce" buttons).

To find the element, the strategies are tried in this order: `#id` (when the id does not look generated), `[data-testid]`, `tag` + role + accessible name, `tag` + exact trimmed text, `cssPath`, `structuralPath`, then position among duplicates. The position strategy is used only when the number of visible duplicates equals `dupCount`, so a changed page does not get a wrong element clicked. The first strategy that matches exactly one connected, visible element wins. If a strategy matches several elements, it falls through to the next one. If nothing matches, the "element not found" toast is shown. The label is `accessibleName || text || tag`, cut to 40 characters.
- *Alternatives:* a single full CSS path breaks on any DOM change; a single XPath has the same problem. Text-only matching is ambiguous. Combining strategies is the usual approach in record-and-replay tools.

### 7. Clicking the element: dispatch the pointer and mouse sequence, then `click()` as a fallback
Activation scrolls the element into view if it is off-screen. It then dispatches `pointerdown`, `mousedown`, `pointerup`, `mouseup` and `click` with coordinates at the element's center, so frameworks that listen to `mousedown` (menus, some React components) respond. For `<a>`, `<button>`, `<input>` and `<label>`, a plain `HTMLElement.click()` is used instead, so the browser's built-in behavior (navigation, form submit) runs exactly once.

### 8. Key listener behavior
There is one `keydown` listener on `window` in the capture phase, so it runs before page handlers. It returns early when:
- `event.repeat` is true
- pick mode is active
- focus is editable (`input` except buttons/checkboxes/radios, `textarea`, `select`, `isContentEditable`) and none of Ctrl, Alt or Meta is held

On a match it calls `preventDefault()` and `stopImmediatePropagation()`.

### 9. Storage schema and sync
- One storage item per site: key `site:<hostname>`, value `{v: 1, bindings: Binding[]}`, where `Binding = {id, combo, locator, label, createdAt}`. Keeping one item per site stays within the 8 KB item limit for typical numbers of bindings (about 30–50 per site) and avoids rewriting one large object.
- `chrome.storage.onChanged` keeps open tabs current: the content script reloads its site's bindings when its key changes.
- Write failures, such as `QUOTA_BYTES` errors, are caught and shown as the "storage full" message.

### 10. Popup ↔ content script messaging
The popup gets the active tab with `chrome.tabs.query`, gets its hostname from `tab.url`, and reads storage directly to list bindings. "Show" and "Re-pick" send `{type:"highlight", id}` and `{type:"startPick", rebindId}` with `chrome.tabs.sendMessage`. If sending fails, the page is unsupported (or was opened before the extension was installed), and the popup shows the "cannot be used on this page" message, with a suggestion to reload in the second case. Messages are typed in `src/shared/messages.ts`.

### 11. Testing
- Unit tests (Vitest + jsdom) cover combo normalization and labels, the reserved-combo check, building and resolving locators against DOM fixtures (including re-rendered and duplicated elements), and the editable-focus rules.
- End-to-end tests (Playwright with the unpacked extension in Chromium) use a local fixture page with a counter button and a re-rendering list. They test pick → bind → reload → press → counter goes up, delete from the popup, and the missing-element toast.

## Risks / Trade-offs

- [Broad `<all_urls>` host permission may scare users or slow Web Store review] → Keep the content script tiny when a site has no bindings. Explain in the listing and in the popup that the extension reads nothing except the elements the user binds.
- [Locator finds the wrong element after a site redesign] → Require exactly one visible match per strategy. Show the label in the popup so users notice, and offer Re-pick.
- [Synthetic events have `isTrusted === false`; some sites ignore them] → Prefer the native `click()` for built-in controls. Document the limitation. Debugger-based trusted input would need the `debugger` permission and is out of scope.
- [Page handlers in the capture phase registered before ours, or sites that cancel key events, could beat the listener] → Registering at `window` in the capture phase from a content script covers almost every case. Accept the rare failures.
- [Bound combo overrides a site's own shortcut] → Intended. The user chose it, and pressing the combo shows the binding is in effect. The duplicate check only covers the extension's own bindings.
- [`chrome.storage.sync` quotas limit the total number of bindings] → Show the storage-full error (spec). Moving to `storage.local` with optional sync later is possible without changing the specs.
- [Pages opened before installation have no content script] → The popup detects the failed message and asks the user to reload the page.

## Migration Plan

This is the first version, so there is nothing to migrate. Release: build, load unpacked for manual QA, then upload to the Chrome Web Store. To roll back, publish the previous version. Stored bindings carry a schema version field (`v: 1` in each site item) so later releases can migrate them.

## Open Questions

- The final default for the pick-mode shortcut (`Alt+Shift+K` suggested). Chrome may report a clash with another extension; users can change it either way.
- The extension icon and branding assets.
