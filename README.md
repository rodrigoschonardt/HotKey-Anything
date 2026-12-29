# Hot Key Anything

A Chrome extension that lets you bind a key press to any element on a web page. Press the key and the element is clicked.

- **Pick, then press.** Choose an element on the page, then press the key combination you want.
- **Per site.** A binding works on every page of the site (hostname) where you made it, and keeps working after reloads and restarts. Elements on different pages can share a combination.
- **Click.** Pressing the combination clicks the element the way a mouse click would.

## Install

Download the `.zip` from the latest [release](https://github.com/rodrigoschonardt/HotKey-Anything/releases) and unzip it into a folder you will keep, because Chrome loads the extension from there. Or build it yourself (Node.js 20+ and npm):

```bash
git clone <this repo> hotkey-anything
cd hotkey-anything
npm install
npm run build
```

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped folder (or `dist/` if you built it).
4. Pin **Hot Key Anything** to the toolbar if you like.

Tabs that were open before installing need a reload before hotkeys work in them.

## Use

### Bind a hotkey

1. On any web page, click the extension icon and choose **Add hotkey**, or press the pick shortcut (`Alt+Shift+K` by default).
2. Move the pointer over the page. The element under it is outlined. Click the one you want. The page does not receive that click.
3. Press the key combination, for example `Alt+N`, `Shift+J` or just `G`.
4. Press **Enter** (or click **Save**) to save it. Press another combination to change it first.

Press **Esc** at any step to cancel without saving.

The extension refuses:
- `Esc`, `Tab` and `Enter`.
- Combinations Chrome keeps for itself, such as `Ctrl+T`, `Ctrl+W`, `Ctrl+N`, `Ctrl+Shift+T` and their `⌘` versions on macOS.

You can reuse a combination on the same site:
- If its other element is not on the current page, the prompt says where else it is used and you save as usual.
- If it already clicks an element on the current page, the extension warns you. **Replace** removes the binding on this page, **Keep both** saves the new one next to it (pressing the combination then clicks the one closest to the cursor), and **Choose another** lets you press a different combination.

### Use a hotkey

Press the combination on any page of that site.
- **Typing:** while the cursor is in a text field, single keys and `Shift+` combinations type normally. Only combinations with `Ctrl`, `Alt`/`⌥` or `⌘` fire there.
- **Holding a key:** a held combination clicks once.
- **Repeated components:** a hotkey works on every copy of its element, such as the Like button of each card. Copies have the same test id, name or text; icons without a name (a tooltip doesn't count) are matched by their place in the component. "Like (5)" and "Like (6)" are not copies.
- **Shared combinations:** several elements of a site can use the same combination. Only those on the current page count.
- **Closest to the cursor:** when several elements could be clicked, the one closest to the cursor in the page's structure is. The cursor is the text cursor while you type in a field or editor, and the mouse pointer otherwise.
- **No clear closest:** if the cursor is outside every component, or two elements are equally close, the element you originally picked is clicked. If that doesn't settle it, nothing is clicked and an alert asks you to move the cursor closer to the one you want. When different hotkeys are in conflict, the alert names them.
- **Missing element:** if the element is not on the current page, a short notice says so and nothing is clicked.

### Manage hotkeys

Click the extension icon to see the current site's hotkeys:
- **Show**, or hover over a row: highlights the element on the page (or its first copy, if the one you picked can't be found), or marks the row "Not found on this page".
- **Re-pick**: keeps the combination and lets you click a different element.
- **Delete**: removes the hotkey right away.

### Change the pick shortcut

Open `chrome://extensions/shortcuts` and change **Pick an element on the page and bind a hotkey to it** under Hot Key Anything. If Chrome reports a conflict with another extension, choose a different combination there.

## Known limitations

- **Iframes and shadow DOM:** elements inside iframes, and inside web components' shadow DOM, cannot be bound.
- **Browser pages:** Chrome does not allow extensions on `chrome://` pages, the Chrome Web Store, or other extensions' pages. The popup says so there.
- **Sites that reject simulated clicks:** the clicks the extension sends are marked as script-generated (`isTrusted: false`), and a few sites ignore those. Links, buttons and form controls get a native `click()`, which avoids most of these problems.
- **Site redesigns:** each binding records several clues about the element (id, test id, role and accessible name, text, CSS path) and uses the first one that matches exactly one visible element. A large redesign can still break a binding. Use **Re-pick** to fix it.
- **Storage limit:** bindings are kept in Chrome sync storage, which holds about 100 KB in total. When it is full, the extension tells you and does not save the binding.

## Permissions

| Permission | Why |
|---|---|
| Content script on all sites (`<all_urls>`) | Hotkeys must work as soon as a page loads, without opening the popup first. On sites with no hotkeys the script only reads that site's (empty) binding list and listens for nothing else. |
| `storage` | Saves your bindings, one entry per site. |
| `activeTab`, `scripting` | Let the popup work with the tab you are looking at. |

The extension never reads page content except the element you pick, and it sends nothing anywhere. Bindings stay in your browser's own sync storage.

## Development

```bash
npm run dev        # Vite dev build with reload (load dist/ unpacked)
npm run build      # production build into dist/
npm run typecheck  # tsc --noEmit
npm test           # unit tests (Vitest + jsdom)
npm run e2e        # builds, then runs Playwright tests with the extension loaded in Chromium
```

The first e2e run needs a browser: `npx playwright install chromium`.

### Release

On an up-to-date `main` with no uncommitted changes:

```bash
npm version minor             # or patch / major: updates the version, commits and tags it
git push --follow-tags
```

The `v*` tag starts the Release workflow, which checks and builds the extension and publishes the `.zip` as a GitHub release. The tag must match the version in `package.json`.

Layout:

```
src/content/     content script: pick mode, key capture, activation, on-page UI
src/background/  service worker: relays the pick shortcut to the tab
src/popup/       popup: list, Show, Re-pick, Delete
src/shared/      key combos, element locators, storage, messages
tests/unit/      Vitest tests
tests/e2e/       Playwright tests and fixture pages
```
