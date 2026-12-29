# element-binding Specification

## Purpose

Lets a user choose any element on a web page and attach a key combination to it, saving the binding so it applies across the whole site.

## Requirements

### Requirement: Start pick mode
The extension SHALL let the user start pick mode on the active tab from the extension popup and from a configurable extension keyboard shortcut.

#### Scenario: Start from popup
- **WHEN** the user clicks "Add hotkey" in the popup while on a regular web page
- **THEN** pick mode starts on that tab and the page shows an on-page hint telling the user to click an element or press Escape to cancel

#### Scenario: Start from extension shortcut
- **WHEN** the user presses the extension's pick-mode shortcut on a regular web page
- **THEN** pick mode starts on that tab

#### Scenario: Unsupported page
- **WHEN** the user tries to start pick mode on a page where extensions cannot run (e.g. `chrome://` pages or the Chrome Web Store)
- **THEN** pick mode does not start and the popup explains that hotkeys cannot be used on this page

### Requirement: Highlight element under pointer
While pick mode is active, the extension SHALL visually highlight the element under the mouse pointer, and the highlight SHALL NOT change the page's layout.

#### Scenario: Hover highlight
- **WHEN** pick mode is active and the user moves the pointer over an element
- **THEN** that element is outlined and the outline follows the pointer to whichever element is under it

### Requirement: Select element without triggering the page
In pick mode, clicking an element SHALL select it as the binding target, and the page SHALL NOT receive that click.

#### Scenario: Pick a button
- **WHEN** pick mode is active and the user clicks a button on the page
- **THEN** the button becomes the selected target, the button's own click behavior does not run, and the extension asks the user to press a key combination

### Requirement: Cancel pick mode
The user SHALL be able to cancel pick mode or key capture at any time with Escape, which leaves the page and the saved bindings unchanged.

#### Scenario: Cancel with Escape
- **WHEN** pick mode or key capture is active and the user presses Escape
- **THEN** the highlight and hints are removed and no binding is saved

### Requirement: Capture key combination
After an element is selected, the extension SHALL capture the next key combination the user presses, made of zero or more modifiers (Ctrl, Alt, Shift, Meta) plus exactly one non-modifier key, and show it to the user before saving.

#### Scenario: Capture a modifier combination
- **WHEN** an element is selected and the user presses Alt+N
- **THEN** the extension shows "Alt+N" as the combination to be bound

#### Scenario: Modifier alone is not a combination
- **WHEN** an element is selected and the user presses and releases only Shift
- **THEN** no combination is captured and the extension keeps waiting

### Requirement: Reject reserved combinations
The extension SHALL refuse to bind Escape, Tab, Enter, and combinations that Chrome reserves for itself and does not pass to pages (such as Ctrl+T, Ctrl+W, Ctrl+N and their macOS Cmd equivalents), and SHALL tell the user why.

#### Scenario: Reserved combination
- **WHEN** the user presses Ctrl+W during key capture
- **THEN** the binding is not saved and the extension says that combination is reserved and asks for another

### Requirement: Share a combination across a site
The extension SHALL allow the same key combination to be bound to more than one element on a site. When the captured combination is already bound on the site but does not click an element on the current page, the extension SHALL let the user save it normally, SHALL say that it is also used elsewhere on the site, and SHALL keep the existing bindings.

#### Scenario: Combination used on another page
- **WHEN** Alt+N is bound to "Next", which is not on the current page, and the user captures Alt+N for "New" on this page and saves
- **THEN** the prompt says Alt+N is also used for "Next" elsewhere on the site, and both bindings are saved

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

### Requirement: Save binding per site
A confirmed binding SHALL be saved for the site's hostname and SHALL apply on every page of that hostname, persisting across reloads, navigation and browser restarts.

#### Scenario: Binding survives reload
- **WHEN** the user binds Alt+N to a button on example.com/page-a and reloads the page
- **THEN** pressing Alt+N still clicks that button

#### Scenario: Binding applies site-wide
- **WHEN** a binding is saved on example.com/page-a and the user opens example.com/page-b, which has an element matching the saved target
- **THEN** pressing the bound combination on page-b clicks that element

#### Scenario: Other sites are unaffected
- **WHEN** a binding is saved on example.com and the user is on other.org
- **THEN** pressing the bound combination on other.org does nothing from the extension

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
