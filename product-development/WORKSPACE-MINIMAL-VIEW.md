# WORKSPACE minimal view: requirements

Status: **replaced** (2026-12-23) by the rows view of [WORKSPACE-COMPACT-LAYOUT.md](WORKSPACE-COMPACT-LAYOUT.md), which shows every button. Still valid: VIEW-2 to VIEW-5 (the switch) and VIEW-18 to VIEW-23 (the link, where rows are `view=minimal`). It was built on 2026-12-08, see [As built](#as-built). It adds to [WORKSPACE-UX.md](WORKSPACE-UX.md) and [KEYBOARD-NAVIGATION.md](KEYBOARD-NAVIGATION.md); where it changes one of their requirements, it says so.

## Goal

The WORKSPACE has many buttons: up to eleven icons in every card header, an Add button below every card, and Add query at the top, the example buttons and Undo on the page. While working on the queries themselves, most of them are clutter. A switch in the header chooses between two densities:

- **Full:** the WORKSPACE as it is now.
- **Minimal:** the same list, in the same arrangement, without the buttons that change the list. Queries and titles stay editable.

## Decisions

- Minimal is about density, not arrangement: the list, the cards and their order look the same, only the buttons go.
- In minimal the hidden buttons are **gone**: there is no More menu and no other way to reach them. To add, remove, move, duplicate, collapse, clear or copy, the user switches back to full. ITEM-18 (no More menu) and KEY-2 stay as they are.
- The structure of the list is fixed in minimal. Editing what is in an item is not: scope edits, the query box, the input of an empty item and the title field all work as in full.
- No card button remains in minimal, not even Copy query. A card header is the badge and the title field.
- The mode is in the link, like the database choice (`db`), so a shared link opens in the mode it was shared in. The colour mode stays in the browser (STYLE-14): it is a personal setting, the view is part of the link.
- Switching to minimal expands every collapsed item, for good: back in full they stay expanded. Without Expand, a collapsed item could not be opened with the mouse.
- The switch is a WORKSPACE button like any other: with an open scope edit, the unfinished-edit dialog asks first (ITEM-9).
- No keyboard shortcut for the switch, in line with KEY-2.

## Terms

- **Full view, minimal view:** the two densities. "Mode" in the code may be used for either, but not "edit mode", which is the scope editor's (`setEditMode`, the WORKSPACE's `editMode`).
- **Structure buttons:** every button that changes which items there are, their order or whether they are collapsed, plus Copy query, Copy full query and Clear query: all card buttons, the Add buttons, the example buttons and Undo.

## Requirements

### The switch

| ID | Requirement | Priority |
|---|---|---|
| VIEW-1 | The header has a switch "View" with two options, Full and Minimal, next to the colour switch and built the same way (a radio group with visible labels, `site/scripts/workspace/color-mode.js` shows the pattern). It shows in both views, at the same place. Changed by HDR-2 in [WORKSPACE-HEADER-SECTION.md](WORKSPACE-HEADER-SECTION.md): View is beside Database now. | Must |
| VIEW-2 | Changing the view never reloads an iframe, and leaves every item's title, query, current node and query box alone. | Must |
| VIEW-3 | With a scope edit open in any item, changing the view first shows the unfinished-edit dialog, as ITEM-9 says, in both directions. Keep editing (or Escape) cancels the change: the switch shows the old view again, and the focus goes back into the edit. Accept edit and Discard edit settle the edit, then the view changes. | Must |
| VIEW-4 | After the change the focus stays on the switch. | Must |
| VIEW-5 | There is no keyboard shortcut for the switch. Tab reaches it as any header control; its arrow keys work as in any radio group. | Must |

### Minimal view

| ID | Requirement | Priority |
|---|---|---|
| VIEW-6 | In minimal, a card header shows only the badge and the title field. All card buttons (STYLE-3: Collapse/Expand, Move up, Move down, Duplicate, Edit query, Copy query, Copy full query, Clear query, Add query after, Remove) are gone, with their group lines and tooltips. | Must |
| VIEW-7 | In minimal, the Add button below every card (ITEM-16), "+ Add query at the top", "Show example", "Show a multiline search example" (ITEM-15) and Undo (ITEM-2) are gone. | Must |
| VIEW-8 | Gone means out of the Tab order and out of the accessibility tree too (`hidden` or `display: none`), not just invisible. | Must |
| VIEW-9 | In minimal, the user can still edit titles in the card header (ITEM-14), and queries through the scope editor, the query box (ITEM-11, but see VIEW-15) and the input of an empty item. References, their chips and warnings, and the database warnings work as in full. | Must |
| VIEW-10 | The rest of the header stays in minimal: the database choice, the colour dropdown, the links and the work-in-progress button. Changed by HDR-15 in [WORKSPACE-HEADER-SECTION.md](WORKSPACE-HEADER-SECTION.md): the colour dropdown and the tool links are in the header section, in both views. | Must |
| VIEW-11 | Switching to minimal expands every collapsed item. They stay expanded when the user switches back to full. | Must |
| VIEW-12 | Switching to minimal ends a pending Undo, as add does (ITEM-3). Its message is gone, also after switching back. | Must |
| VIEW-13 | A WORKSPACE without items, or with only clear items, is one clear item in minimal too (ITEM-5, ITEM-10), and the user can type its query and title. The example buttons don't show, even though every item is clear. | Must |
| VIEW-14 | Keyboard navigation works as in full, except that cards have no buttons: the Tab order is, for each card, its title, then the item (changes KEY-1). Alt+Up / Alt+Down, the digits, T, Enter and Escape work as in KEYBOARD-NAVIGATION.md. No item is collapsed in minimal, so KEY-7 does not come up. | Must |
| VIEW-15 | In full, "Edit query" shows an item's query box (ITEM-11, KEY-10). In minimal, Enter on an item whose query is empty or has an error still goes to its query box (KEY-10); an item with a valid query is edited with the scope editor. | Must |
| VIEW-16 | Nothing scrolls the page sideways at 375px in either view (A11Y-7). The view switch may wrap below the colour switch. | Must |
| VIEW-17 | Both views work in light, dark and greyscale mode, with the contrasts of A11Y-1. | Must |

### The link

| ID | Requirement | Priority |
|---|---|---|
| VIEW-18 | Minimal is stored in the WORKSPACE's link as `view=minimal`. Full leaves `view` out of the link, so a link made in full looks exactly as it does now. | Must |
| VIEW-19 | A link without `view` opens in full. So does a link with an empty or unknown value (`view=`, `view=foo`, `view=Minimal`): without an error, and the value is dropped from the link at its next update, as `db` does with an unknown database. | Must |
| VIEW-20 | Every link that loads now still loads, with the same items, titles, queries and database (COMP-1). `view` is a new, optional parameter: the item parameters and `db` don't change (REF-8). | Must |
| VIEW-21 | Changing the view updates the link at once, by replacing it, like every other change: it adds nothing to the browser history. | Must |
| VIEW-22 | A version of the WORKSPACE without this feature ignores `view`, so a minimal link opens there in full, with all its items. | Must |
| VIEW-23 | An EDITOR opened directly is not affected: it has no view switch, and ignores `view` (COMP-2). Items don't get the view in their query string. | Must |

## Scenarios

To become Playwright tests, in a new `playwright/workspace-minimal-view.spec.ts`. Unless stated otherwise: three items with the titles A, B and C and a query each.

1. **Switch:** choose Minimal. The card headers show only badge and title; no Add, example or Undo button is on the page; Tab from A's title reaches A's item, then B's title. The link has `view=minimal`. Choose Full: every button is back and `view` is gone from the link.
2. **No reload:** in full, select a scope in B with the keyboard and type in C's query box. Switch to minimal and back. No iframe has loaded again (same `load` count), B's current node and C's typed text are still there.
3. **Edit in minimal:** in minimal, rename B and edit a scope in A. The link has both changes; after a reload in minimal they are still there.
4. **Empty item:** open `/workspace/?view=minimal`. There is one clear item, without example buttons; typing a query in its input works.
5. **Collapsed:** in full, collapse A and B, switch to minimal. Both are expanded. Switch back to full: both stay expanded.
6. **Undo ends:** in full, remove B, switch to minimal and back. There is no Undo.
7. **Unfinished edit:** in full, start a scope edit in C and choose Minimal. The dialog asks about the edit in C. Keep editing: the switch shows Full again, every button is still there, the focus is back in the edit. Choose Minimal again and Accept edit: C has the edited query, and the view is minimal. The same from minimal to full.
8. **Old links:** a link from before this feature (items and `db`, no `view`) opens in full with the same items, titles, queries and database, and its link doesn't change.
9. **Bad values:** `view=`, `view=foo` and `view=Minimal` open in full, without console errors, and `view` is gone from the link after the next change.
10. **History:** switch the view three times. Back leaves the WORKSPACE, as now.
11. **References:** with A `aa` and C `#1 OR bb`, switch to minimal. C's chip and its tooltip are there; remove A's query in A: the problem shows in C as in full.
12. **Keyboard:** in minimal, Alt+Down, Alt+Up and the digits select the items; Enter on an item with an empty query goes to its query box.
13. **Narrow screen:** at 375px wide, neither view scrolls sideways.
14. **Layout:** screenshots of minimal in light, dark and greyscale (in `workspace-layout.spec.ts`, with new baselines). The full-view baselines don't change.
15. **EDITOR opened directly:** `/index.html?view=minimal` looks and works as `/index.html`.

## Open questions

- **Copying in minimal.** With Copy query gone, the user selects the query by hand. A click on the visualisation starts a scope edit, so selecting its text may not work. If so, the query box (Enter on the item) is the way, or Copy query comes back after all.
- **Does the first-time user notice the switch?** A minimal link sent to a colleague opens without any Add button. The switch is the only hint; a short text next to it ("Buttons hidden") could help.

## As built

- `site/scripts/workspace/view-mode.js` reads `view` and sets `data-view` on `<html>` in the head; `setView` in `workspace.js` expands, ends Undo, writes the link and announces the view. One CSS rule in `site/workspace/style.css` hides the buttons with `display: none`.
- The unfinished-edit guard (`unfinished-edit.js`) catches clicks on the view radios as well as on buttons. Arrow keys in a radio group click too, so they wait as well.
- "New workspace" stays in minimal: it opens another WORKSPACE and doesn't change this list.
- In minimal, a valid query is edited by selecting the item (Escape in its title, a digit or Alt+Up/Down) and pressing Enter: a scope edit of the whole query, which keeps a space on each side, as in full.

## Technical notes

Written before building.


- `db` is read, validated and written in `site/scripts/workspace/workspace.js`; `view` can follow the same path (a value that isn't `minimal` is full and is left out when the link is written).
- One class or attribute on `<html>` (e.g. `data-view="minimal"`) can hide the buttons in `site/workspace/style.css`. Set it before the first paint, like `data-theme`, so a minimal link doesn't flash the full view. The items need nothing: their own buttons are already hidden in the WORKSPACE.
- The switch runs through `workspace/unfinished-edit.js` like other buttons. For Keep editing, the radio must be set back to the old value, because a radio changes before its `change` handler runs.
- Collapse goes through `setCollapsed`, which also asks iframe-resizer to measure the item again; expanding all items at once must not reload them.
- Removing a button out of view must not leave the focus on it: the switch has the focus when the view changes (VIEW-4), so this only matters if the view is ever changed some other way.
