# Spec Delta

## ADDED Requirements

### Requirement: Match copies of the bound element
The extension SHALL treat every visible copy of a bound element on the page as a possible target. A copy is an element of the same kind with the same test id, the same role and name, or the same text. For an element with none of these, a copy is one in the same place within a repeated component that also has no name or text; a tooltip title does not count as a name.

#### Scenario: Button repeated in every card
- **WHEN** Alt+L is bound to the "Like" button of the first card, and the user presses Alt+L with the mouse over the third card
- **THEN** the third card's "Like" button is clicked

#### Scenario: Icon buttons without names
- **WHEN** each row has two unnamed icon buttons, Alt+D is bound to the second one in the first row, and the user presses Alt+D with the mouse over another row
- **THEN** the second icon button of that row is clicked

#### Scenario: Tooltip title removed while hovered
- **WHEN** a page removes a button's title while the mouse is over it, the user binds that button in one field, and then presses the combination while typing in another field that has the same button
- **THEN** the button of the field being typed in is clicked

#### Scenario: Different name is not a copy
- **WHEN** Alt+L is bound to "Like" and the mouse is over a card that has only a "Share" button
- **THEN** "Share" is not clicked

### Requirement: Determine the cursor position
The extension SHALL start its search from the text cursor when focus is in an editable field, and otherwise from the element under the mouse pointer at the moment of the key press. If neither is available, there is no cursor position.

#### Scenario: Typing in one component while the mouse is over another
- **WHEN** the user is typing in the second editor, the mouse is over the first editor, and the user presses a combination bound to a toolbar button both editors have
- **THEN** the second editor's button is clicked

#### Scenario: Focus on a button
- **WHEN** focus is on a button in the first card and the mouse is over the second card
- **THEN** the search starts from the second card

#### Scenario: Page scrolled under a still mouse
- **WHEN** the user scrolls so that a different card is under the mouse, without moving it, and presses the combination
- **THEN** the search starts from the card now under the mouse

### Requirement: Find the element closest to the cursor
When a pressed combination has several possible targets on the page, the extension SHALL find the nearest container around the cursor that holds at least one of them, and click the target in it that is the fewest levels down. The whole page SHALL NOT count as a container. The cursor gives no clear answer if two targets are equally close or no container holds one.

#### Scenario: Nested components
- **WHEN** a comment has its own "Reply" button and contains nested replies that each have a "Reply" button deeper inside, and the user presses the combination with the mouse over the outer comment's text
- **THEN** the outer comment's "Reply" button is clicked

#### Scenario: Different elements sharing a combination
- **WHEN** Alt+N is bound to "Next" in a gallery and "New" in a sidebar on the same page, and the user presses Alt+N with the mouse inside the sidebar
- **THEN** "New" is clicked and no alert is shown

#### Scenario: Only one target on the page
- **WHEN** the page has a single possible target and the cursor is anywhere on the page
- **THEN** that target is clicked

### Requirement: Fall back to the picked element
When the cursor gives no clear answer, the extension SHALL click the exact element the user picked if it can be identified and is the only such element for the combination. If only copies can be found, it SHALL click nothing and SHALL show a non-blocking alert asking the user to move the cursor closer to the one they want.

#### Scenario: Cursor outside every component
- **WHEN** Alt+L is bound to the second card's "Like" button and the user presses Alt+L with the mouse outside all cards
- **THEN** the second card's "Like" button is clicked

#### Scenario: Picked element cannot be identified
- **WHEN** the page has several copies, none can be identified as the picked one, and the cursor is outside all of them
- **THEN** nothing is clicked and an alert says there are several matches and to move the cursor closer to one

## MODIFIED Requirements

### Requirement: Choose the bound element on the current page
When a pressed combination has several bindings on the site, the extension SHALL consider only those whose element, or a copy of it, is on the current page. A binding whose saved name or text matches the element found SHALL take precedence over one that matches only by position in the page. If more than one element remains, the one closest to the cursor SHALL be chosen.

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
If the picked elements of two or more bindings for a pressed combination are on the current page and the cursor gives no clear answer between them, the extension SHALL click none of them and SHALL show a non-blocking on-page alert naming the combination and the bindings in conflict. The key press SHALL be suppressed like any other handled key.

#### Scenario: Two bound elements on the page
- **WHEN** Alt+N is bound to both "Next" and "Like", both are on the current page, and the user presses Alt+N with the cursor equally close to both or outside every container that holds them
- **THEN** neither is clicked and an alert says Alt+N is in conflict on this page between "Next" and "Like"

#### Scenario: Conflict resolved
- **WHEN** the user deletes the "Like" binding and presses Alt+N on the same page
- **THEN** "Next" is clicked and no alert is shown

#### Scenario: Typing is not interrupted
- **WHEN** `G` is bound to two elements on the current page and the user types "g" into a text field
- **THEN** the letter is typed and no alert is shown
