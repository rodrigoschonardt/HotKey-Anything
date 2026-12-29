# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Missing element feedback
If none of the elements bound to a combination can be found on the page when it is pressed, the extension SHALL click nothing and SHALL show a brief, non-blocking on-page notice naming the binding.

#### Scenario: Element not on page
- **WHEN** Alt+N is bound on example.com and the user presses Alt+N on a page of example.com without the bound element
- **THEN** nothing is clicked and a notice such as "Alt+N: element not found on this page" appears briefly and then disappears

#### Scenario: Shared combination with no element on page
- **WHEN** Alt+N is bound to two elements on example.com and the user presses Alt+N on a page with neither
- **THEN** nothing is clicked and a single "element not found" notice appears
