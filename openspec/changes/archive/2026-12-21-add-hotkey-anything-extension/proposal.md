# Proposal

## Why

Many web pages make users reach for the mouse to hit the same button over and over (a "Next" link, a "Like" button, a "Submit" button, a player control) and offer no keyboard shortcut for it. Hot Key Anything is a Chrome extension that lets a user attach their own key press to any element on a page, so that one keystroke clicks it.

## What Changes

- New Chrome extension (Manifest V3) named **Hot Key Anything**, built from scratch in this repository (greenfield: there is no code yet).
- **Pick mode**: the user starts pick mode from the extension popup (or a shortcut for the extension itself). The element under the pointer is highlighted; clicking it selects it without triggering the page's own click handler.
- **Key capture**: after picking, the user presses the key combination to bind (e.g. `Alt+N`, `Shift+J`, `G`). The extension rejects combinations that are reserved or already bound on that site, and saves the binding.
- **Activation**: on any page of a site that has bindings, pressing a bound combination finds the element again and simulates a click on it. Key presses made while typing in a text field are ignored unless the combo includes a modifier key.
- **Per-site persistence**: bindings are stored per site (hostname) in `chrome.storage.sync` and apply to every page on that site, including after a reload or a new visit.
- **Management**: the popup lists the current site's bindings (key combo, short element label) and lets the user delete them or pick a different element for one. It also shows briefly on the page when a binding cannot find its element.
- Out of scope for this change: actions other than click (focus, scroll, toggle), Vimium-style hint overlays, URL-pattern or per-page scoping, import/export, syncing to other browsers, and elements inside cross-origin iframes or closed shadow roots.

## Capabilities

### New Capabilities
- `element-binding`: Pick mode, choosing an element on a page, capturing and validating a key combination, and saving the binding scoped to the site.
- `hotkey-activation`: Listening for key presses on pages, matching them to the site's bindings, finding the bound element again and clicking it, and the rules for when keys are ignored.
- `binding-management`: Viewing, deleting and re-picking a site's saved bindings from the extension popup, plus feedback when a binding's element is missing.

### Modified Capabilities
<!-- None: no existing specs in this project. -->

## Impact

- New codebase: Manifest V3 extension with a content script (pick mode, key listener, click dispatch), a background service worker (messaging and extension shortcut), and a popup UI.
- Permissions: `storage`, `activeTab`, `scripting`, and a content script on `<all_urls>` so bindings work without the user opening the popup first. This broad host access needs a clear justification in the Chrome Web Store listing.
- Dependencies: TypeScript and a bundler for the build; no runtime libraries are needed.
- Storage: `chrome.storage.sync` quotas (about 100 KB total, 8 KB per item) cap how many bindings can be saved per site and in total.
