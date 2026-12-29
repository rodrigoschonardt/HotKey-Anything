# Spec Delta

## MODIFIED Requirements

### Requirement: Warn about conflicts on the current page
When the captured combination already clicks an element on the current page, or a copy of a bound element, the extension SHALL warn the user before saving, naming the existing bindings in conflict, and SHALL offer to replace them, keep both, or choose another combination. The warning SHALL say that keeping both clicks the one closest to the cursor. It SHALL NOT overwrite a binding without the user choosing to replace it.

#### Scenario: Warning shown
- **WHEN** Alt+N is bound to "Next" on the current page and the user captures Alt+N for "Like" on the same page
- **THEN** the extension says Alt+N already clicks "Next" on this page and offers "Replace", "Keep both" and "Choose another"

#### Scenario: Replace
- **WHEN** the user chooses "Replace"
- **THEN** the new binding is saved, the bindings named in the warning are removed, and bindings of the same combination for elements not on this page are kept

#### Scenario: Keep both
- **WHEN** the user chooses "Keep both"
- **THEN** the new binding is saved and all existing bindings are kept

#### Scenario: Choose another
- **WHEN** the user chooses "Choose another"
- **THEN** nothing is saved and the extension waits for another combination

### Requirement: Record a re-findable element description
When saving, the extension SHALL store enough description of the selected element to find it again on later page loads even when the page has been re-rendered, plus a short human-readable label (e.g. its visible text or accessible name).

#### Scenario: Element found after re-render
- **WHEN** a bound element is removed and re-created by the page's scripts with the same identifying attributes
- **THEN** pressing the bound combination clicks the re-created element

#### Scenario: One of several identical elements with regenerated ids
- **WHEN** the user binds the second of two identical toolbar buttons, and the page gives its containers new random ids on every load
- **THEN** after a reload, pressing the bound combination with the cursor outside both toolbars' components clicks the second button

#### Scenario: Element picked while the page marks it as hovered
- **WHEN** the page adds a temporary state class (such as `is-hover` or `active`) to the element while the user points at it during pick mode
- **THEN** the saved description does not depend on that class, and the binding still works after a reload
