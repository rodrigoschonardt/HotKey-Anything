# Proposal

## Why

A key combination can be bound to only one element per site, so the user cannot reuse, say, Alt+N for the "Next" button on one page and the "New" button on another page of the same site. The combination should work on whichever page has one of its elements, and only be a problem when the current page has more than one.

## What Changes

- The same key combination can be bound to several elements on one site.
- Pressing a shared combination clicks the one bound element that is on the current page, exactly as a single binding does today.
- If two or more of the bound elements are on the current page, nothing is clicked and an on-page alert names the hotkeys in conflict.
- While binding, a combination used only elsewhere on the site can be saved normally, with a note saying where it is already used.
- While binding, if the combination already clicks an element on the current page, the extension warns and offers **Replace**, **Keep both** or **Choose another**.

Out of scope: limiting a binding to a URL or path, alerting on page load before any key is pressed, a chooser for conflicting elements, and conflict markers in the popup.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `element-binding`: the "one element per combination per site" rule is replaced by a warning that applies only to conflicts on the current page.
- `hotkey-activation`: a combination can have several candidate elements; adds rules for choosing the one on the page and for alerting on a conflict.

## Impact

- `src/shared/storage.ts`: adding bindings, lookup by combination, removal of the duplicate error.
- `src/shared/locator.ts`: reports how trustworthy a match is; new shared matching module next to it.
- `src/content/activate.ts` and `src/content/pick.ts`: activation and the capture prompts.
- Unit and end-to-end tests, and `README.md`.
- No new permissions or dependencies. The stored data format is unchanged, so existing hotkeys keep working.
