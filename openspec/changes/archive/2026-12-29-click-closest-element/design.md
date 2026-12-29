# Design

## Context

See proposal.md for motivation. `matchLocator` tries clues in order and accepts only one that matches exactly one visible element. Identical copies are told apart by `cssPath`, `structuralPath` or `dupIndex`, or not found at all. `matchBindings` gathers one match per binding, prefers confirmed over weak ones, and `Activator.onKeyDown` alerts when two different elements remain. The mouse position is not tracked today.

## Goals / Non-Goals

**Goals:**
- Work with locators already saved, with no new stored fields.
- Do the search only on a key press; keep ongoing cost to remembering the pointer position.
- Leave pages with a single possible target behaving exactly as today.

**Non-Goals:**
- Recognizing copies whose names differ, such as "Delete item A" and "Delete item B" or "Like (5)" and "Like (6)", unless they share a test id.

## Decisions

### 1. Finding copies: `copiesOf(locator, doc)` in `locator.ts`
Uses the first of these clues that is recorded and matches more than one visible element with the same tag:
1. test id
2. role + accessible name
3. text

If the locator has none of these clues, it uses the id-free path (`structuralPath`, or `cssPath` when that has no id) with `:nth-of-type()` removed from the segments above the first button or link in the path (or above the last segment, if there is none), and keeps only elements that also have no name or text. A `title` is not treated as a name here: tooltip scripts often remove it while the button is hovered, so the picked button was saved without one while its copies still have it. Outer segments without a class (such as `tr > td`) are dropped when a segment further in has one, so the component also matches outside that layout. So `li:nth-of-type(3) > button:nth-of-type(2) > svg` finds the second button's icon in every row, but not the first's. Picking an icon button usually picks the icon inside it, so the button's own position has to be kept.

If nothing matches more than one element, there are no copies and only the exact match counts.
- *Alternative:* record a component signature when binding. More precise, but existing hotkeys would need to be bound again.
- *Alternative:* use the relaxed path for named elements too. It would treat "Share" as a copy of "Like".

### 2. `matchBindings` returns all possible targets
Each entry gains `exact: boolean`. For each binding it returns the `matchLocator` result (`exact: true`) plus its copies (`exact: false`, always confirmed), without repeating the exact element. The confirmed-over-weak rule then applies across all entries, so a weak exact match loses to any copy.

### 3. Cursor position
In `src/content/closest.ts`, `cursorElement(doc, pointer)` returns:
- if the focused element is editable (the existing `isEditable` rule): the element holding the text selection when it lies inside the focused element, otherwise the focused element. This matters for one large contenteditable that contains several blocks.
- otherwise `doc.elementFromPoint(x, y)` for the last pointer position
- otherwise null

The search runs on the main document, so a cursor inside a shadow root is represented by its host element. The activator records coordinates from a passive capture-phase `pointermove` listener, added and removed with the `keydown` listener, and clears them when the pointer leaves the page. Reading the element at press time, not at move time, handles scrolling and re-rendering.
- *Alternative:* the `:hover` selector. It can be stale after scrolling and is harder to test.

### 4. Closest element
`closestTo(origin, elements)` walks from `origin` up through its parents. At the first ancestor that is or contains any of the elements, it counts the levels down to each one inside and returns the one with the fewest, or null on a tie. It stops with null at `<body>`, because at that point the cursor is outside every component.
- *Alternative:* distance in pixels. A button in the neighboring card can be nearer on screen than the one in the card being pointed at.
- *Alternative:* give up when the first container has several matches. That fails for nested comments, where the outer button is clearly the closer one.

### 5. Order of decisions on key press
After the existing pick-mode, typing, suppression and auto-repeat checks, with the distinct elements from `matchBindings`:
1. None: "element not found" toast.
2. One: click it.
3. `closestTo` finds one: click it.
4. Exactly one distinct exact element: click it.
5. Two or more exact elements: the conflict toast, ending with "Move the cursor closer to the one you want, or delete or re-pick one in the extension popup."
6. Only copies: a toast such as `Alt+L: several matches on this page. Move the cursor closer to the one you want.`

Both alerts stay for 5 seconds.

### 6. Bind prompt and Show
The bind prompt already warns when `matchBindings` returns confirmed entries, so it covers copies once bindings are listed only once each. Its text changes from "clicks neither" to say that the one closest to the cursor is clicked. The `highlight` message handler shows the exact match, or else the first copy in page order. Pick mode itself still picks one exact element.

## Risks / Trade-offs

- [A hotkey meant for one specific "Save" now clicks another "Save" when the cursor is in that one's container] → This is the requested behavior, noted in the README. A setting to target only the picked copy can be added later.
- [In a wide container holding different elements, the fewest-levels rule can choose one the user finds surprising] → Ties never guess and `<body>` is excluded. Choosing by levels is needed for nested components.
- [The relaxed path can match unrelated unnamed icons] → It keeps the position of the button or link, requires no name or text, and is used only when no other clue exists.
- [Before the mouse first moves after a page load, the pointer position is unknown] → The picked element is clicked, as today.

## Migration Plan

No data migration. Rolling back restores the previous behavior with the same stored hotkeys.
