# WORKSPACE header section: requirements

Status: **built** (2026-12-11). See [As built](#as-built). It adds to [WORKSPACE-UX.md](WORKSPACE-UX.md) and [WORKSPACE-MINIMAL-VIEW.md](WORKSPACE-MINIMAL-VIEW.md); where it changes one of their requirements, it says so.

## Goal

The WORKSPACE's header takes up a lot of space and attention: the tool links, View, Keyboard keys, Scope editor, Database and Colours, on four lines, above every query. Most of them are needed once in a while, not while working on the queries. They go into one collapsible section, collapsed by default, so the header is short and only what changes the queries stays in sight.

## Decisions

- **In the section:** the links MedSyntax Editor and MedSyntax Framework, the Colours dropdown, Export… and Import… (added later, [WORKSPACE-IMPORT-EXPORT.md](WORKSPACE-IMPORT-EXPORT.md)), and the two help disclosures Keyboard keys manual and Scope editor manual.
- **Stays visible:** the brand, the heading, "Workspace for multiline searches", the work-in-progress button, "Report an issue", View and Database. View and Database decide what the list looks like and which warnings show, so hiding them would hide why the page looks as it does.
- "Report an issue" moves next to the work-in-progress button: both are about the experimental state of the WORKSPACE.
- View and Database share one row.
- The section is one disclosure row (`<details>`) with the label **Links, colours, import/export & help**, and no summary of the current settings next to it. Open, it shows its contents in place and pushes the list down; it never floats over the items.
- Keyboard keys and Scope editor stay disclosures of their own inside the section: opening the section shows their two labels, not their contents. Each remembers its own state in the browser, as the section does.
- It is collapsed for a new visitor. After that, open or collapsed is remembered in the browser, like the colour choice (STYLE-14), not in the link.
- Full and minimal view treat it the same, with the same remembered state.
- No keyboard shortcut for it, in line with KEY-2 and VIEW-5. Escape with the focus inside the open section collapses it.
- Colours is one click further away than now. That is accepted: the choice is remembered, so it is usually made once per browser.

## Terms

- **Header section:** the new collapsible section. "Section" in the code; not "menu", which is the EDITOR's dropdown (`editor/menu.js`).

## Requirements

### The visible header

| ID | Requirement | Priority |
|---|---|---|
| HDR-1 | The header shows, always: the heading MedSyntaxMulti as one wordmark ("MedSyntax" bold, "Multi" regular and softer; it replaces the separate brand mark), the line "Workspace for multiline searches" with the work-in-progress button and, after it, the "Report an issue" link (same address, new tab, as now). This changes STYLE-1: the link to the EDITOR is in the section. | Must |
| HDR-2 | Below it, View and Database are on one row, in that order. They wrap onto two lines on a narrow screen, never sideways (A11Y-7). This changes VIEW-1: View is no longer next to the colour dropdown. | Must |
| HDR-3 | The section's toggle is the last line of the header, below View and Database. | Must |

### The section

| ID | Requirement | Priority |
|---|---|---|
| HDR-4 | The toggle reads "Links, colours, import/export & help", with an arrow that shows whether the section is open, like the help disclosures now. Its accessible name is that text; its state is announced as expanded or collapsed. | Must |
| HDR-5 | Open, the section shows, in this order: the two tool links (MedSyntax Editor and MedSyntax Framework; the WORKSPACE doesn't link to itself), the Colours dropdown, and the Keyboard keys manual and Scope editor manual disclosures. Collapsed, none of them is in the Tab order or the accessibility tree. | Must |
| HDR-6 | Keyboard keys and Scope editor keep their contents and behaviour, including the "Number keys work on the whole page" switch. Each is collapsed for a new visitor; after that, opening or collapsing it is remembered in the browser (`localStorage`, one key each), as HDR-7 says for the section. Collapsing the section hides them, open or not; opening it again, or a reload, shows them as they were. | Must |
| HDR-7 | A new visitor sees the section collapsed. Opening or collapsing it is remembered in the browser (`localStorage`) and used on the next load, in every tab. If it can't be stored, the state lasts until the page closes. | Must |
| HDR-8 | A remembered open section shows open from the first paint: the page doesn't flash collapsed first, and the list doesn't jump down after loading. | Must |
| HDR-9 | The state is not in the link. A link opens with the section as this browser remembers it; links don't change (COMP-1). | Must |
| HDR-10 | Opening or collapsing the section never reloads an iframe and leaves every item's title, query, current node, query box and open scope edit alone. It does not show the unfinished-edit dialog (ITEM-9), as the help disclosures don't now: it changes nothing in the list. | Must |
| HDR-11 | The colour choice works as now (STYLE-14), also while the section is collapsed: the page keeps the chosen colours, and a reload restores them. | Must |

### Keyboard, views and screens

| ID | Requirement | Priority |
|---|---|---|
| HDR-12 | Tab reaches, in order: the work-in-progress button, "Report an issue", View, Database, the section's toggle, and, if it is open, its links, Colours and the two help toggles. Enter and Space on the toggle open and collapse it; the focus stays on the toggle. The navigation keys of KEYBOARD-NAVIGATION.md do nothing in the header, as now (KEY-2). | Must |
| HDR-13 | Escape with the focus inside the open section (a link, Colours, a help toggle, the number-keys switch or anything in the help) collapses the section and puts the focus on its toggle. The help disclosures keep their state (HDR-6). While the Colours dropdown's list is open, Escape only closes that list, as in any dropdown. Escape on the toggle itself, or anywhere outside the section, does what it does now. | Must |
| HDR-14 | The digits select items from the header as from anywhere outside a text field (unless switched off), also with the focus on the section's toggle. | Must |
| HDR-15 | Minimal view shows the same section, in the same state, at the same place. This changes VIEW-10: the colour dropdown and the tool links are in the section in both views. | Must |
| HDR-16 | Nothing scrolls the page sideways at 375px, with the section open or collapsed, in either view (A11Y-7). | Must |
| HDR-17 | The toggle and the section's contents have the contrasts of A11Y-1 in light, dark and greyscale mode. | Must |
| HDR-18 | An EDITOR opened directly is not affected (COMP-2). | Must |

## Scenarios

To become Playwright tests, in a new `playwright/workspace-header-section.spec.ts`. Unless stated otherwise: a fresh browser (nothing stored) and three items A, B and C with a query each.

1. **First visit:** open the WORKSPACE. The section is collapsed: "Report an issue", View, Database and the toggle show; the tool links, Colours, Keyboard keys and Scope editor are not visible and not reachable with Tab.
2. **Open and remember:** open the section. The links, Colours and the two help toggles show; Keyboard keys and Scope editor are still collapsed. Reload: the section is open from the start. Collapse it and reload: collapsed.
3. **Other tabs:** open the section, then open the WORKSPACE in a new tab: the section is open there too.
4. **No reload:** select a scope in B with the keyboard and type in C's query box. Open and collapse the section. No iframe has loaded again (same `load` count); B's current node and C's typed text are still there.
5. **Open scope edit:** start a scope edit in C, then open the section. No dialog; the edit is still open.
6. **Nested help:** open the section and Keyboard keys, then collapse the section and open it again. Keyboard keys is still open, Scope editor still collapsed. Reload: the same. Switch off the number keys inside it: the digits no longer select items.
7. **Escape:** open the section and Keyboard keys, Tab to the number-keys switch and press Escape. The section is collapsed, the focus is on its toggle, and opening it again shows Keyboard keys still open. Open the Colours dropdown's list and press Escape: only the list closes, the section stays open.
8. **Colours:** open the section, choose Dark, collapse it. The page stays dark; after a reload it is still dark and the section still collapsed.
9. **Keyboard:** Tab from the work-in-progress button reaches "Report an issue", View, Database and the toggle. Enter opens the section, the focus stays on the toggle, and Tab then reaches MedSyntax Editor. A digit with the focus on the toggle selects that item.
10. **Minimal:** open the section in full, switch to minimal: the section is still open, with the same contents. Collapse it, switch back to full: collapsed.
11. **Links:** an old link (items, `db`, `view=minimal`) opens with the same items, database and view, and its link doesn't change when the section is opened.
12. **Narrow screen:** at 375px wide, with the section open and collapsed, in both views, nothing scrolls sideways.
13. **Layout:** screenshots in light, dark and greyscale, full and minimal (`workspace-layout.spec.ts`), with the section collapsed, and one with it open. Their baselines change.

## Effect on existing tests

Every test that uses the tool links, the Colours dropdown, Keyboard keys, Scope editor or the number-keys switch must open the section first (today in `workspace.spec.ts`, `workspace-ux.spec.ts`, `workspace-keyboard.spec.ts` and the layout screenshots). A helper in `playwright/helpers.ts` (`openHeaderSection`) does that, so the tests don't each find the toggle. Tests that start with something stored, like `markWipNoticeSeen` in `base-test.ts`, must not get the section open by accident from an earlier test: each test has its own storage.

## As built

- `site/scripts/workspace/header-section.js`, a classic script in the head like `color-mode.js`, sets `data-header-section="open"` on `<html>` before the first paint; CSS in `site/workspace/style.css` shows the section's contents only then. Its `DOMContentLoaded` handler sets `aria-expanded`, the toggle's click, Escape and the two help disclosures.
- The toggle is a `<button aria-expanded aria-controls>`, not a `<details>`: a closed `<details>` can't be shown open by CSS, so it would flash collapsed before a script opens it (HDR-8). It behaves as a disclosure. Its arrow is drawn with CSS borders, so it is not part of the button's accessible name.
- The unfinished-edit guard leaves the toggle alone by its id (`header-section-toggle`).
- Escape on an open Colours list (drawn by the browser) can't be tested with Playwright; the handler leaves an Escape that something else already handled (`defaultPrevented`) alone.
- Keyboard keys manual and Scope editor manual stand one below the other, below Colours (`.header-help`); an open one takes the full width. Since 2026-12-23 the header is a toolbar ([WORKSPACE-COMPACT-LAYOUT.md](WORKSPACE-COMPACT-LAYOUT.md), step 1), which changes HDR-1 to HDR-3: from 1366px the wordmark with its line, View, Database and the toggle are on one row, and narrower they wrap in that order. The toggle stays in its place when the section opens; the contents are a box with a light border below the row, as wide as the items.

## Technical notes

Written before building.

- The section can be a `<details>` around the existing `nav`, the colour dropdown and `.header-help` in `site/workspace/index.html`, with the Database and View controls moved out to one row and the issue link moved next to `#show-wip-notice`.
- HDR-8: set the `open` attribute before the first paint. `site/scripts/workspace/color-mode.js` is a classic script in the head that does this for `data-theme`; the section's state can be read the same way (a small classic head script, or a data attribute on `<html>` that CSS uses until the module sets `open`). A `toggle` listener writes the state.
- HDR-13: one `keydown` listener on the section; the WORKSPACE's own key handlers in `workspace.js` must not act on that Escape too. Whether an open `<select>` list keeps its Escape from the page differs per browser and OS: check it in all three, and if the listener does see it, ignore the Escape that closed the list.
- The unfinished-edit guard (`workspace/unfinished-edit.js`) catches clicks on `button` and the view radios only, so the toggle (`summary`) and Colours (`select`) already pass by it (HDR-10).
- CLAUDE.md, `WORKSPACE-UX.md` (STYLE-1) and `WORKSPACE-MINIMAL-VIEW.md` (VIEW-1, VIEW-10) need a line pointing here once it is built.
