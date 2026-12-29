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

### Requirement: Choose the bound element on the current page
When a pressed combination has several bindings on the site, the extension SHALL click the element of the one binding whose element is on the current page. A binding whose saved name or text matches the element found SHALL take precedence over one that matches only by position in the page.

#### Scenario: Different pages, same combination
- **WHEN** Alt+N is bound to "Next" and to "New" on example.com, and the user presses Alt+N on a page that contains only "New"
- **THEN** "New" is clicked and no alert is shown

#### Scenario: Several bindings lead to the same element
- **WHEN** two bindings for Alt+N both match the same element on the current page
- **THEN** that element is clicked exactly once and no alert is shown

#### Scenario: Unrelated element in the same position
- **WHEN** a page contains "New" and, where "Next" sits on other pages, an unrelated element with a different name, and the user presses Alt+N
- **THEN** "New" is clicked and no alert is shown

### Requirement: Alert on conflicting bindings
If a pressed combination matches two or more different elements on the current page, the extension SHALL click none of them and SHALL show a non-blocking on-page alert naming the combination and the bindings in conflict. The key press SHALL be suppressed like any other handled key.

#### Scenario: Two bound elements on the page
- **WHEN** Alt+N is bound to both "Next" and "Like", both are on the current page, and the user presses Alt+N
- **THEN** neither is clicked and an alert says Alt+N is in conflict on this page between "Next" and "Like"

#### Scenario: Conflict resolved
- **WHEN** the user deletes the "Like" binding and presses Alt+N on the same page
- **THEN** "Next" is clicked and no alert is shown

#### Scenario: Typing is not interrupted
- **WHEN** `G` is bound to two elements on the current page and the user types "g" into a text field
- **THEN** the letter is typed and no alert is shown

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
If none of the elements bound to a combination can be found on the page when it is pressed, the extension SHALL click nothing and SHALL show a brief, non-blocking on-page notice naming the binding.

#### Scenario: Element not on page
- **WHEN** Alt+N is bound on example.com and the user presses Alt+N on a page of example.com without the bound element
- **THEN** nothing is clicked and a notice such as "Alt+N: element not found on this page" appears briefly and then disappears

#### Scenario: Shared combination with no element on page
- **WHEN** Alt+N is bound to two elements on example.com and the user presses Alt+N on a page with neither
- **THEN** nothing is clicked and a single "element not found" notice appears

### Requirement: Bindings available without opening the popup
Bindings for a site SHALL be active as soon as a page of that site loads, without the user opening the popup, and SHALL update on open tabs when bindings are added, changed or deleted.

#### Scenario: Fresh visit
- **WHEN** the user opens a new tab to a site that has saved bindings
- **THEN** the bindings work without any further action

#### Scenario: Binding deleted while tab is open
- **WHEN** the user deletes a binding from the popup while a page of that site is open
- **THEN** pressing that combination on the open page no longer clicks anything
