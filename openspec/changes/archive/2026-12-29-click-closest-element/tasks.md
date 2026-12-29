# Tasks

## 1. Matching

- [x] 1.1 Add `copiesOf` to `src/shared/locator.ts` following design decision 1. Verify in `tests/unit/locator.test.ts`: copies by test id, by role + name and by text; unnamed icons in rows keep their last position; an element with a different name is not a copy; hidden copies are ignored; a unique element has no copies
- [x] 1.2 Extend `matchBindings` in `src/shared/match.ts` with copies and `exact`. Verify in `tests/unit/match.test.ts`: exact plus copies without repeats, copies only, and a copy preferred over another binding's weak match

## 2. Closest element

- [x] 2.1 Add `closestTo` in `src/content/closest.ts`. Verify in a new `tests/unit/closest.test.ts`: target inside the cursor's component, cursor on the target or its child, nested components, a tie, and cursor on `<body>` or outside every component
- [x] 2.2 Add `cursorElement` in the same file, sharing the `isEditable` rule. Verify in the same test file (stubbing `elementFromPoint`, which jsdom lacks): editable focus wins over the mouse, selection inside a contenteditable, focus on a button uses the mouse, and no known position

## 3. Activation

- [x] 3.1 Track the pointer in `Activator` alongside the `keydown` listener, clearing it when the pointer leaves the page. Verify in `tests/unit/activate.test.ts` that no pointer listener exists without bindings and that it is removed on `stop`
- [x] 3.2 Apply the decision order from design decision 5 in `onKeyDown`, with both alert texts. Verify in `tests/unit/activate.test.ts`: mouse in another card, typing in one component with the mouse over another, shared combination settled by the cursor, fallback to the picked element, conflict alert, several-matches alert, and existing tests still passing
- [x] 3.3 Update "Use a hotkey" in `README.md` (copies, how the cursor is used, the fallback, both alerts). Verify the text matches the behavior and messages in the code

## 4. Bind prompt and popup

- [x] 4.1 Update the conflict warning in `src/content/pick.ts`, naming each binding once. Verify in `tests/unit/pick.test.ts` with the new text, and with an existing binding that has only copies on the page
- [x] 4.2 Make the `highlight` handler in `src/content/index.ts` fall back to the first copy, with the choice in a function that can be unit tested. Verify with a test covering exact, copies only and neither
- [x] 4.3 Update the bind and "Show" parts of `README.md`. Verify the text matches the prompt and popup

## 5. End-to-end check

- [x] 5.1 Add a fixture `tests/e2e/fixtures/cards.html` with repeated cards and nested comments, and `tests/e2e/closest.spec.ts` covering: mouse over another card, page scrolled under a still mouse, nested comments, and mouse outside all cards. Add a case on `editors.html` where the user types in the first editor after binding the second one's button. Verify `npm run typecheck`, `npm test` and `npm run e2e` all pass in full, including the existing `duplicates` and `shared` tests

## 6. Reported case: tooltips that remove the title

- [x] 6.1 In `copiesOf`, stop treating a `title` as a different name for an unnamed element, and ignore outer wrappers without a class. Verify with the reported locator in `tests/unit/locator.test.ts` and with `tests/e2e/fixtures/tooltips.html` in `tests/e2e/closest.spec.ts`, both failing before the fix, and all other checks passing
