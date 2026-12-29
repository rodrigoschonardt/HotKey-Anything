# Spec Delta

## MODIFIED Requirements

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
