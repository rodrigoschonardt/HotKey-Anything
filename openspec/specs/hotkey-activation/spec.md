# hotkey-activation Specification

## Purpose

Turns a key press on a page into a click on the element the user bound to that key, following clear rules for when key presses are ignored so normal typing and browsing are not disrupted.

## Requirements

### Requirement: Click bound element on key press
When the user presses a key combination bound on the current site, the extension SHALL find the bound element on the page and click it the way a real user click would, triggering the page's normal click behavior.

#### Scenario: Bound key clicks element
- **WHEN** Alt+N is bound to the "Next" link on example.com and the user presses Alt+N on a page of example.com containing that link
- **THEN** the "Next" link is clicked and the page reacts as it would to a mouse click

#### Scenario: Unbound key passes through
- **WHEN** the user presses a combination that is not bound on the current site
- **THEN** the extension does nothing and the page receives the key press normally

### Requirement: Suppress default for handled keys
When a key press triggers a binding, the extension SHALL stop the page and browser from also acting on that key press.

#### Scenario: Handled key does not reach page
- **WHEN** the user presses a bound combination and the element is clicked
- **THEN** the page's own handlers for that key press do not run

### Requirement: Ignore keys while typing
Key presses made while focus is in an editable field (text inputs, textareas, selects, contenteditable elements) SHALL NOT trigger a binding unless the combination includes Ctrl, Alt or Meta.

#### Scenario: Plain key while typing
- **WHEN** `G` is bound and the user types "g" into a text field
- **THEN** the letter is typed into the field and no element is clicked

#### Scenario: Modifier combination while typing
- **WHEN** Alt+N is bound and the user presses Alt+N while focus is in a text field
- **THEN** the bound element is clicked

### Requirement: Ignore auto-repeat
Holding a bound combination down SHALL trigger the binding only once until the key is released and pressed again.

#### Scenario: Key held down
- **WHEN** the user holds down a bound combination
- **THEN** the bound element is clicked exactly once

### Requirement: No activation during pick mode
Bindings SHALL NOT fire while pick mode or key capture is active on the tab.

#### Scenario: Pressing bound key during capture
- **WHEN** key capture is active and the user presses a combination already bound on the site
- **THEN** no element is clicked and the press is treated as the combination being captured

### Requirement: Missing element feedback
If the bound element cannot be found on the page when its combination is pressed, the extension SHALL click nothing and SHALL show a brief, non-blocking on-page notice naming the binding.

#### Scenario: Element not on page
- **WHEN** Alt+N is bound on example.com and the user presses Alt+N on a page of example.com without the bound element
- **THEN** nothing is clicked and a notice such as "Alt+N: element not found on this page" appears briefly and then disappears

### Requirement: Bindings available without opening the popup
Bindings for a site SHALL be active as soon as a page of that site loads, without the user opening the popup, and SHALL update on open tabs when bindings are added, changed or deleted.

#### Scenario: Fresh visit
- **WHEN** the user opens a new tab to a site that has saved bindings
- **THEN** the bindings work without any further action

#### Scenario: Binding deleted while tab is open
- **WHEN** the user deletes a binding from the popup while a page of that site is open
- **THEN** pressing that combination on the open page no longer clicks anything
