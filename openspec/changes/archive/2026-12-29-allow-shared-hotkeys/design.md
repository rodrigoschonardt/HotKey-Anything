# Design

## Context

See proposal.md for motivation. Today `addBinding` rejects or replaces any binding with the same combo, and `Activator.onKeyDown` takes the first binding `findByCombo` returns, then resolves its locator. Bindings are stored in an array per hostname, each with its own id, and Show, Re-pick and Delete all work by id. So the storage format and popup already cope with repeated combos.

`resolveLocator` tries clues from strong (id, test id, name, text) to weak (`cssPath`, `structuralPath`). `cssPath` only had to be unique on the page where it was built, and can be as short as `button.primary`. On another page it can match an unrelated element. With several bindings per combo, that would raise false conflicts on pages that really have one bound element.

## Goals / Non-Goals

**Goals:**
- One definition of "conflict" shared by activation and the bind prompt.
- A site with one binding per combo behaves exactly as today.

**Non-Goals:**
- Changing how a single locator is resolved or recorded.

## Decisions

### 1. Decide by element presence, not by saved URL
The candidates for a combo are all of the site's bindings, filtered at key press by which elements are visible on the page.
- *Alternative:* store the path with each binding. Paths with ids (`/items/42`) would need patterns, and it would break the existing promise that a binding works on every page of the site.

### 2. Rank matches as confirmed or weak
`locator.ts` gains `matchLocator(locator, doc): { el, confirmed } | null`, and `resolveLocator` becomes a wrapper returning `el`. A match is weak only when the locator recorded an id, test id, role + name or text, and the found element agrees with none of them. A locator with no such clues has nothing to contradict it, so its match counts as confirmed.
- *Alternative:* treat all matches equally. Simpler, but causes the false conflicts described above.
- *Alternative:* drop weak matches entirely. That would break single bindings whose element text changed.

### 3. One shared matching function
A new `src/shared/match.ts` exports `matchBindings(bindings, doc): { binding, el }[]`. It resolves each binding and returns the confirmed matches, or the weak ones if there are no confirmed matches. It does not merge matches for the same element; callers do that where needed.

### 4. Activation
`onKeyDown` gets candidates from `bindingsForCombo` (replaces `findByCombo`). The pick-mode, typing, suppression and auto-repeat checks stay as they are and run first. Then, by number of distinct elements in `matchBindings`:
- 0: the existing "not found" toast
- 1: `clickElement`, once
- 2 or more: click nothing and show a toast such as `Alt+N: conflict on this page between “Next” and “Like”. Delete or re-pick one in the extension popup.` for 5 seconds, longer than the default 2.5 because there is more to read

Resolution happens on each press, so pages that change without reloading are always judged by their current content.
- *Alternative:* click the first match and warn. Clicking the wrong element can be destructive.
- *Alternative:* scan on page load. Content often arrives later, so this needs a DOM observer on every page and would alert users who never press the key.

### 5. Bind prompt
`PickSession.capture` runs `matchBindings` over the existing bindings for the combo:
- No bindings: the confirm prompt, unchanged.
- Bindings, but no confirmed match on this page: the confirm prompt plus a line naming where else the combo is used. Weak matches do not count, because the element being picked is itself a confirmed match and would win.
- Confirmed matches: the `conflict` stage, with **Choose another**, **Keep both** and **Replace**. This includes the case where an existing binding already targets the picked element.

To tell the cases apart, the result of `matchBindings` carries `confirmed` through on each entry.

### 6. Storage API
`addBinding(hostname, binding, { replaceIds })` appends the binding and removes only the listed ids. `DuplicateComboError` and the `replace` flag are removed. The caller passes the ids named in the warning, so Replace never removes a binding the user was not shown. The schema stays at `v: 1`.

### 7. Re-pick
Re-pick keeps saving immediately without a conflict prompt. If it creates a conflict, the alert on the next key press reports it.

## Risks / Trade-offs

- [An element whose name changed since binding, such as "Like (5)" to "Like (6)", with no id or test id, is a weak match, so a second confirmed element is clicked without an alert] → Accepted. It is rarer than unrelated elements sharing a short CSS path, and Re-pick refreshes the clues.
- [Two bindings for generic names, such as "Open", can both match a page where only one was bound] → The alert names both, and the user can delete or re-pick one.
- [More bindings per site use up the 8 KB sync item sooner] → The existing storage-full message covers it.

## Migration Plan

No data migration. If rolled back, or on a synced device still running the old version, stored shared combos remain readable, but only the first binding for a combo fires, and Replace there removes all bindings for that combo.
