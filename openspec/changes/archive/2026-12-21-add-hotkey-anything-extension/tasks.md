# Tasks

Code lives at the repository root (`/Users/rodrigoschonardt/codes/hka`), outside `openspec/`.

## 1. Project scaffolding

- [x] 1.1 Create `package.json`, `tsconfig.json`, and `vite.config.ts` with `@crxjs/vite-plugin`, plus Vitest (jsdom) and Playwright dev dependencies; verify `npm install` succeeds and `npm run build` produces `dist/`
- [x] 1.2 Write `manifest` config (MV3, name "Hot Key Anything", permissions `storage`/`activeTab`/`scripting`, content script on `<all_urls>` at `document_idle` top-frame only, background service worker, popup, `commands.start-pick` with suggested `Alt+Shift+K`); verify the unpacked `dist/` loads in Chrome with no manifest errors
- [x] 1.3 Create the `src/content`, `src/background`, `src/popup`, `src/shared` entry stubs and `npm test` / `npm run e2e` scripts; verify `npm test` runs (zero tests passing) and the extension loads with an empty popup

## 2. Shared core: key combos, storage, messages

- [x] 2.1 Implement `src/shared/keys.ts`: combo from `KeyboardEvent` (`code` + modifiers, modifier-only → null), equality, platform-aware display label, reserved-combo deny-list (Escape, Tab, Enter, Ctrl/Cmd+T/W/N/Q, Shift+N/T…); verify with Vitest unit tests covering macOS Alt+N, Shift, modifier-only and reserved cases
- [x] 2.2 Implement `src/shared/storage.ts`: `site:<hostname>` items shaped `{v:1, bindings}`, get/add/replace/delete/update-locator, duplicate-combo detection, quota error surfaced as a typed `StorageFullError`; verify with unit tests using a mocked `chrome.storage.sync` (including quota failure)
- [x] 2.3 Define typed messages in `src/shared/messages.ts` (`startPick {rebindId?}`, `highlight {id}`, response shapes); verify by type-checking with `tsc --noEmit`

## 3. Element locator

- [x] 3.1 Implement `buildLocator(el)` in `src/shared/locator.ts` (id unless generated, testId from `data-testid|data-test|data-qa`, role + accessible name, trimmed text, tag, unique short `cssPath` without hash-like classes) and `labelFor(locator)` (≤40 chars); verify with jsdom fixture tests
- [x] 3.2 Implement `resolveLocator(locator, document)` with ordered strategies requiring exactly one connected, visible match, falling through on multiple matches; verify unit tests for: element re-created after re-render, duplicated text falling through to `cssPath`, missing element → null

## 4. Pick mode and key capture (element-binding)

- [x] 4.1 Build the on-page UI host in `src/content/overlay.ts` (closed shadow root, highlight box from `getBoundingClientRect`, hint bar, capture prompt, toast) and verify by unit test that mounting it does not change the target element's layout or styles
- [x] 4.2 Implement pick mode in `src/content/pick.ts`: capture-phase pointer/mouse/click listeners that block the page, highlight following `pointermove`, Escape cancels and cleans up; verify with a jsdom test that the page's click handler does not fire during a pick and that all listeners/UI are removed after cancel
- [x] 4.3 Implement the key capture step: show the captured combo, reject reserved combos with a message, on duplicate offer "Replace" / "Choose another", confirm → build the locator and save; show the storage-full message on `StorageFullError`; verify unit tests for each branch
- [x] 4.4 Implement re-pick (`startPick {rebindId}`): skip capture and update only the locator/label; Escape keeps the original; verify with a unit test
- [x] 4.5 Wire `startPick` from the content script's message listener and the background `commands.onCommand` relay; verify manually that both the popup button stub and the shortcut start pick mode on a normal page

## 5. Hotkey activation

- [x] 5.1 Implement `src/content/activate.ts`: load the site's bindings on start, register the capture-phase `keydown` listener only when bindings exist, reload on `storage.onChanged` for the site key; verify a unit test that deleting a binding in storage stops it from firing
- [x] 5.2 Implement the ignore rules (repeat, pick mode active, editable focus without Ctrl/Alt/Meta) and `preventDefault` + `stopImmediatePropagation` on a match; verify unit tests for each rule including contenteditable and an Alt combination in a text field
- [x] 5.3 Implement the click dispatch: scroll into view, native `click()` for `a`/`button`/`input`/`label`, otherwise the pointer → mouse → click event sequence at the element's center; verify unit tests that a native button fires exactly one click and a `div` handler that listens to `mousedown` responds
- [x] 5.4 Show the "<combo>: element not found on this page" toast when resolve fails, and click nothing; verify with a unit test

## 6. Popup (binding-management)

- [x] 6.1 Build the popup UI (`src/popup/`): show the active tab's hostname, list its bindings (combo label + element label), empty state with "Add hotkey", unsupported-page message when the tab URL or the message send fails (with a "reload the page" hint for tabs opened before install); verify manually on example.com, a site without bindings, and `chrome://extensions`
- [x] 6.2 Add per-binding actions: Delete (updates storage, list refreshes), Show (sends `highlight`; content script highlights and scrolls, or replies not-found and the popup marks the row), Re-pick (sends `startPick {rebindId}` and closes the popup); verify with unit tests of the popup logic using a mocked `chrome` API
- [x] 6.3 Write `README.md` covering installing unpacked, how to bind/use/manage hotkeys, changing the pick shortcut at `chrome://extensions/shortcuts`, known limitations (iframes, shadow DOM, untrusted events, `chrome://` pages) and the permission rationale; verify the build/install steps by following them from a clean clone

## 7. End-to-end verification

- [x] 7.1 Add the Playwright setup that launches Chromium with the unpacked `dist/` and a local fixture page (counter button, re-rendering list, text field); verify `npm run e2e` starts and opens the fixture
- [x] 7.2 E2E: pick the counter button → bind Alt+N → reload → press Alt+N → counter goes up by exactly 1; a plain-key binding does not fire while typing in the text field; verify the test passes
- [x] 7.3 E2E: a binding on a re-rendered list item still fires; deleting from the popup stops it; pressing a binding whose element is gone shows the toast; a binding does not fire on a second origin; verify the tests pass
- [x] 7.4 Run `openspec validate add-hotkey-anything-extension --strict` and a manual smoke test on two real sites; verify both pass with no errors

## 8. Locator robustness fixes (found in use)

- [x] 8.1 Leave state classes (`is-*`, `has-*`, `hover`, `active`, `focus`, `selected`, `open`…) out of saved CSS paths; verify with a unit test where a hover class is present at pick time
- [x] 8.2 Save an id-free `structuralPath` and try it after `cssPath`; verify with a unit test of two identical editors whose ids are regenerated between bind and resolve
- [x] 8.3 Save `dupIndex`/`dupCount` for elements whose role + name or text is shared, and use it as the last strategy only when the visible duplicate count matches; verify unit tests for the match and the count-mismatch (returns null) cases
- [x] 8.4 E2E: bind the second of two rich-text toolbars whose ids change on every load, reload, press the combo, and verify the second toolbar's button receives the click; also bind a link that gets a hover class and verify it fires after reload
