# Tasks

## 1. Matching

- [x] 1.1 Add `matchLocator` to `src/shared/locator.ts` with the confirmed/weak rule from design decision 2, and make `resolveLocator` wrap it. Verify with new cases in `tests/unit/locator.test.ts` (match by name, path match with a different name is weak, locator without clues is confirmed) and all existing locator tests passing unchanged
- [x] 1.2 Add `src/shared/match.ts` with `matchBindings`, each entry carrying `binding`, `el` and `confirmed`. Verify with a new `tests/unit/match.test.ts` covering no match, one match, two matches, confirmed preferred over weak, and weak used when nothing is confirmed

## 2. Storage and activation

- [x] 2.1 In `src/shared/storage.ts`, add `bindingsForCombo` and give `addBinding` a `replaceIds` option that removes only those ids; allow repeated combos. Verify in `tests/unit/storage.test.ts` that two bindings with one combo are both stored and that `replaceIds` leaves other bindings of that combo in place
- [x] 2.2 Update `Activator.onKeyDown` in `src/content/activate.ts` to click the single matching element, or show the 5-second conflict toast and click nothing. Verify in `tests/unit/activate.test.ts`: only one element present, both present, both bindings on the same element (one click), neither present (one toast), conflict cleared by deleting a binding, plain key while typing, and key suppressed on conflict

## 3. Bind prompt

- [x] 3.1 Update `PickSession` in `src/content/pick.ts` for the three cases in design decision 5, with **Replace**, **Keep both** and **Choose another**, escaping all labels. Replace the duplicate-combo test in `tests/unit/pick.test.ts` with cases for the "also used elsewhere" note and each of the three choices, and verify they pass
- [x] 3.2 Remove `findByCombo`, `DuplicateComboError` and the `replace` option along with their old tests. Verify `npm run typecheck` and `npm test` pass and a search finds no remaining uses
- [x] 3.3 Update `README.md`: the refused-combinations list, "Per site", and "Use a hotkey" (shared combinations and the conflict alert). Verify the text matches the prompts and toast in the code

## 4. End-to-end check

- [x] 4.1 Add `tests/e2e/shared.spec.ts` using the existing fixtures: bind Alt+N to Count on `index.html` and to a link on `editors.html`, and check each page clicks its own element; then bind Alt+N to a second element on `index.html` with "Keep both" and check that pressing it changes no counter and shows the alert. Verify `npm run e2e` passes in full
