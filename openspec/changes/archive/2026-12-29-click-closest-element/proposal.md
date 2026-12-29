# Proposal

## Why

Pages often repeat a component (cards, rows, comments, editors), and each copy has the same button. Today a hotkey clicks only the one copy that was picked, and a hotkey shared by two elements on the page clicks neither. The user is already pointing at or typing in the component they mean, so the extension should use that.

## What Changes

- A hotkey works on every copy of the bound element in repeated components, not only the copy that was picked. **BREAKING** for a hotkey bound to one copy: with the cursor in another copy's component, that copy is now clicked instead.
- When several elements could be clicked, the extension clicks the one closest to the cursor in the page structure. It searches outward from the cursor, then down into the nearest container that has a match.
- "Cursor" means the text cursor while the user is typing in a field or editor, and the mouse pointer otherwise.
- When the cursor gives no clear answer, the exact element that was picked is clicked, as today. If that is not possible either, nothing is clicked and an alert is shown.
- The conflict alert for different elements sharing a hotkey now appears only when neither the cursor nor the picked element settles it.
- "Show" in the popup highlights a copy when the picked element itself is not on the page.

Out of scope: a per-hotkey setting to target only the picked copy, previewing which element will be clicked, closeness by distance on screen, and iframes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hotkey-activation`: adds copies, the cursor and closest-element rules; changes how one element is chosen and when the conflict alert appears.
- `element-binding`: the identical-elements scenario now depends on the cursor, and the conflict warning covers copies.
- `binding-management`: "Show" falls back to a copy of the element.

## Impact

- `src/shared/locator.ts`, `src/shared/match.ts`: find copies of a bound element.
- New `src/content/closest.ts`: cursor and closest-element logic.
- `src/content/activate.ts`, `src/content/pick.ts`, `src/content/index.ts`: use the new matching.
- Unit and end-to-end tests, one new fixture page, and `README.md`.
- No new permissions, dependencies or stored data. Existing hotkeys gain the new behavior without being bound again.
