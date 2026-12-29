# Spec Delta

## REMOVED Requirements

### Requirement: Reject duplicate combinations on a site
**Reason**: A combination can now be bound to several elements on one site; only elements on the same page conflict.
**Migration**: None needed. Existing bindings keep working. See "Share a combination across a site" and "Warn about conflicts on the current page".

## ADDED Requirements

### Requirement: Share a combination across a site
The extension SHALL allow the same key combination to be bound to more than one element on a site. When the captured combination is already bound on the site but does not click an element on the current page, the extension SHALL let the user save it normally, SHALL say that it is also used elsewhere on the site, and SHALL keep the existing bindings.

#### Scenario: Combination used on another page
- **WHEN** Alt+N is bound to "Next", which is not on the current page, and the user captures Alt+N for "New" on this page and saves
- **THEN** the prompt says Alt+N is also used for "Next" elsewhere on the site, and both bindings are saved

### Requirement: Warn about conflicts on the current page
When the captured combination already clicks an element on the current page, the extension SHALL warn the user before saving, naming the existing bindings in conflict, and SHALL offer to replace them, keep both, or choose another combination. It SHALL NOT overwrite a binding without the user choosing to replace it.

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
