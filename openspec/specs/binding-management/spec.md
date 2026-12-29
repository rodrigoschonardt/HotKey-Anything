# binding-management Specification

## Purpose

Gives users a place to see, remove and fix the hotkeys they have bound on the current site, so bindings stay understandable and correctable over time.

## Requirements

### Requirement: List current site's bindings
The popup SHALL list every binding saved for the active tab's site, each showing its key combination and the element's short label.

#### Scenario: Site with bindings
- **WHEN** the user opens the popup on example.com, which has bindings for Alt+N ("Next") and Shift+L ("Like")
- **THEN** the popup lists both, each with its combination and label

#### Scenario: Site without bindings
- **WHEN** the user opens the popup on a site with no bindings
- **THEN** the popup says there are no hotkeys for this site and offers "Add hotkey"

### Requirement: Locate a binding's element
Each listed binding SHALL offer a way to show which element it targets on the current page. If the picked element cannot be identified but copies of it are on the page, the first copy SHALL be shown.

#### Scenario: Highlight from popup
- **WHEN** the user hovers over or selects "Show" on a binding in the popup and its element is on the page
- **THEN** the element is highlighted on the page and scrolled into view

#### Scenario: Only copies present
- **WHEN** the user asks to show a binding whose picked element cannot be identified, on a page with several copies of it
- **THEN** the first copy is highlighted and the binding is not marked as "not found on this page"

#### Scenario: Element not present
- **WHEN** the user asks to show a binding with neither its element nor a copy on the current page
- **THEN** the popup marks that binding as "not found on this page"

### Requirement: Delete a binding
The user SHALL be able to delete any binding for the current site from the popup; the deletion takes effect immediately.

#### Scenario: Delete
- **WHEN** the user deletes the Alt+N binding on example.com
- **THEN** it disappears from the list and pressing Alt+N on example.com no longer clicks anything

### Requirement: Re-pick a binding's element
The user SHALL be able to keep a binding's key combination and choose a new target element for it through pick mode.

#### Scenario: Re-pick
- **WHEN** the user chooses "Re-pick" on the Alt+N binding and clicks a different element in pick mode
- **THEN** Alt+N now clicks the newly picked element, and no key capture step is needed

#### Scenario: Re-pick cancelled
- **WHEN** the user starts a re-pick and presses Escape
- **THEN** the Alt+N binding keeps its original target

### Requirement: Storage limit feedback
If a binding cannot be saved because the extension's storage limit is reached, the extension SHALL tell the user and SHALL NOT report the binding as saved.

#### Scenario: Quota exceeded
- **WHEN** the user confirms a new binding and saving fails because storage is full
- **THEN** the extension shows that the hotkey could not be saved because storage is full, and the binding does not appear in the list
