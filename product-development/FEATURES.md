# Features

Medsyntax is a syntax assistant for (medical) search engine queries with a scope-driven editor.

## Query input
- Query title field and query text area (auto-resizing)
- Clear button to reset the query
- Demo button that loads an example query
- Clean-up of the input: a space between AND, OR or NOT and a bracket wherever they meet, with the operator in uppercase (`x and(y)` becomes `x AND (y)`). On purpose also inside quotes and words: `"heart AND(lung)"`, `(door)ORAL drug` and `FOR(heart)` get a space too

## Syntax visualisation
- Live parsing and rendering of the query into a nested visual structure
- Highlights for:
  - Boolean operators: `AND`, `OR`, `NOT`
  - Round brackets `( )` and square brackets `[ ]`
  - Quoted phrases `"..."`
  - Proximity/NEAR operators
  - Embase-style field syntax
- Colour or greyscale display mode
- Menu with contact, issues, licence, the MedSyntax Framework, the WORKSPACE and PicoMedSyntax, the MedSyntax Framework and the WORKSPACE also as links next to the menu button (not in items); the WORKSPACE header links to the EDITOR, the MedSyntax Framework and the issues

## Syntax checks (warnings)
- Unbalanced `(` / `)` brackets
- Unbalanced `[` / `]` brackets
- Odd number of quote signs. Apostrophes count as single quotes, on purpose: `Crohn's disease` gets this warning, and in `Crohn's AND Parkinson's` the text between them is quoted
- Duplicate `OR` / `AND` operators
- Ambiguous mixing of `AND` and `OR` at the same bracket level

### Database checks (WORKSPACE only)
- One database for the whole WORKSPACE, chosen in its header: PubMed, Embase, Ovid, CINAHL (EBSCO), MEDLINE (EBSCO), PsycINFO (Ovid), PsycINFO (EBSCO), Cochrane Library, Web of Science, Scopus or Europe PMC. Saved in the link as `db=<id>`; "No database" (the default, and every link without `db`) runs no checks and leaves `db` out of the link
- Each item checks its query against it, with one warning per kind and the spot in the query: syntax from another database, unknown field codes, wildcards the database doesn't have, proximity without a number, `AND NOT` (Scopus) versus `NOT`, lower-case operators in PubMed, a missing field tag in Web of Science (not for a query with references)
- Ported from the "database choice" of the MedSyntax Framework (the `Medsyntax-Framework` branch of mrgtverleg-lgtm/MedsyntaxQA): `site/scripts/databases.js`, shown by `site/scripts/editor/item-database.js`

## Scope-driven editor
- Hover over the visualisation to pick the scope of an edit (highlighted)
- Click to open a dynamic input field for that scope
- `Enter` confirms the edit; clicking outside cancels it
- A button pressed while a scope edit is open first asks about it: Accept edit, Discard edit or Keep editing (`unfinished-edit.js`; in the WORKSPACE for every item with an open edit)
- In the WORKSPACE only one scope edit is open at a time: starting one in another item first asks about the open one with the same dialog (ITEM-19; tests: `workspace-one-scope-edit.spec.ts`)
- Animated demo GIF and quick guide in the help modal

## Sharing
- Query and title are compressed (LZString) into the URL, so links are shareable
- Loading a URL restores the query and title
- The EDITOR writes its link 200 ms after the last key, as one Back step, or at once when you leave the field, finish an action, copy the link or leave the page
- Copy-query and copy-link buttons (clipboard)

## WORKSPACE (MedSyntaxMulti)
- A list of queries (items), each an embedded EDITOR, kept in one shareable link
- A work-in-progress warning (experimental v0.1, links may not open in later versions) as a modal, once per browser tab; the "v0.1 · work in progress" link in the header shows it again. It links to the GitHub issues (for now `tedoutlook/medsyntaxqa/issues`), and has a 🦀 in its title
- Add, duplicate, move, collapse, clear the query, and remove (after a confirmation) with Undo, without disturbing other items
- New workspace: opens an empty WORKSPACE in a new tab
- Edit, copy and clear query in the card header; the card's buttons are icons (Lucide) with their text in tooltips, without a More menu
- The classic look of the EDITOR (light grey, whitesmoke, Tahoma, dark orange hover) with a charcoal accent, also in dark mode, where the visualisation and an empty item's input are on dark paper
- Title per item in its card header, and a Show example button with four PICO queries while every item is clear
- Items and the header fill the width of the window, also when zoomed out (no maximum width)
- Number and colour per item; a switch for system, light, dark or greyscale colours, remembered in the browser
- The query box shows while editing; otherwise only the visualisation
- An empty item has no query box but the scope editor's input: Enter enters the query, Escape, Tab or a click outside cancels, unbalanced brackets or quotes keep it open (tests: `workspace-empty-item.spec.ts`)
- Opening the page or loading an example leaves nothing selected; a number key or Tab starts keyboard navigation
- Keyboard navigation through items and scopes, and scope editing without a mouse
- 9 item colours (badge and card border), contrasting with their neighbours and repeating after item 9, so the digit keys 1–9 each pick a different colour
- "Scope editor" fold-out next to "Keyboard keys" in the header: the EDITOR's animated manual (`medsyntax_demo_1.gif`) and a three-step quick guide
- Selecting an item selects its whole query as a scope; Enter edits it in the scope editor
- The keyboard marker has dashes and a glow in the item's colour; the glow pulses when the selection moves
- The query that the keyboard selects is centered in the viewport
- Typing a query's number selects it, from anywhere except a text field (can be limited to navigation mode)
- Combine items: `#1 AND (#3 OR #7)` refers to other items, as coloured chips. References follow their item when items are moved, added or removed; Copy full query copies the combined query, and Show a multiline search example shows how
- Items without a title and query are dropped on reload
- A View switch in the header, Full or Minimal: minimal hides every button that changes the list (card buttons, Add, examples, Undo), expands collapsed items and keeps queries and titles editable. Saved in the link as `view=minimal`; every link without it opens in full (tests: `workspace-minimal-view.spec.ts`)

## Embedding
- iframe-resizer support for embedding in other pages

## Tooling
- jQuery fallbacks in the EDITOR and WORKSPACE: code.jquery.com, then jsDelivr, then cdnjs, then a local copy; the CDN files are checked with an SRI hash
- Playwright end-to-end tests (`npm run pw-test`, `npm run pw-test-ui`), also as Claude Code skills (`/.pw-test-chromium`, `/.pw-test-all`, `/.pw-test-gui`, `/.pw-codegen`, `/.pw-report`)
- Claude Code hooks that report how long each shell command took (`.claude/settings.json`, needs `jq`)
- GitHub Pages deployment via `.github/workflows/static.yml` (publishes only `site/`)
- Qodana code analysis config
- `site/workspace/`: MedSyntaxMulti experimental version (v0.1), see WORKSPACE above

---

## TODO

### Bugs / code questions
- [x] EDITOR scrolled sideways on narrow screens (375px): the title box (`size="100"`) and the hidden 400px copy tooltips were wider than the screen, and without a viewport tag phones zoomed out a 980px layout. Fixed with `max-width` on `.query-title` and `.tooltiptext` and a viewport meta tag (tests: `editor-layout.spec.ts` "no horizontal page scroll at 375px wide")
- [x] WORKSPACE dropped new empty items on reload. First fixed by restoring every item; since the new WORKSPACE UX, clear items are dropped on purpose (ITEM-10 in `product-development/workspace-ux.md`)
- [x] Alerts were blocked in WORKSPACE items (the iframes' `sandbox` lacked `allow-modals`), so an invalid scope edit gave no message
- [x] Clear button: hide syntax warnings, and reset `stringLatestString` so re-entering the same query renders it again (`clearQuery` in `site/scripts/editor/editor.js`; tests in `editor-controls.spec.ts`)
- [x] Firefox: Discard edit, asked when the input of an empty item got the focus, opened the dialog again and kept the edit. Closing the dialog puts the focus back in that input, which asked again before the answer was handled. The WORKSPACE now ignores a repeat ask from the item that already waits (`askBeforeScopeEdit` in `site/scripts/workspace/unfinished-edit.js`; test: `workspace-one-scope-edit.spec.ts` "the input of an empty item asks first")
- [ ] Verify the `savedLatestInputTime !== latestInputTime` check in `renderParsedQuery` actually works (`site/scripts/editor/editor.js` TODO)
- [x] `site/scripts/key-commands.js` was a stub (only `console.log`s): removed; the keys are in `site/scripts/editor/item-keyboard.js`
- [x] Typing in the query box during a scope edit did not update the visualisation; it now renders the query and cancels the edit (`syntaxCheck` in `site/index.html`; tests: `editor-edge-cases.spec.ts` "during a scope edit")
- [ ] EDITOR bugs with a `test.fail` test in `playwright/editor-edge-cases.spec.ts` (remove that line when fixed):
  - [ ] **Security (XSS):** HTML in a query, also from a shared link, runs as code (`innerHTML`, unescaped)
  - [x] Fast typing in Safari stopped rendering: over 100 history changes in 10 seconds (`updateUrl` called `replaceState` and `pushState` per key). The EDITOR now writes its link after a 200 ms pause (`writeEditorLink`; test: "typing fast")
  - [x] Terms were not recognised if they started with a symbol or non-ASCII letter, or were a one-letter last term (`vitamin AND D`, `#1 AND #2`, `é AND écart`), and such a last term was left out of the scope; `syntaxParser` now makes any remaining text a term (tests: "terms")
  - [x] Brackets inside quotes gave a false bracket warning (`"smile :)"`); the bracket checks now leave out quoted text (tests: "smile")
  - [x] Wrongly ordered brackets that balance gave no warning (`(heart))((lung)`, `([)]`), and the scope editor accepted them; every closing bracket must now close the last open one of its kind (tests: "(heart))((lung)", "interleaved", "wrong order")
  - [ ] Misplaced operators give no warning (`AND heart`, `heart AND`, `heart AND OR lung`, `heart NOT NOT lung`)
  - [x] Operators between tabs or non-breaking spaces were not recognised; these now become regular spaces (tests: "is recognised")
  - [ ] HTML, entities and `___` are changed in the visualisation, and can be lost when a scope edit is confirmed
  - [x] The Back button changed the link but not the query; Back and Forward now show the query and title of the link (`restoreFromLink` in `editor.js`; test: "the Back button", not run yet)
  - [x] A link with malformed percent-encoding stopped the start-up code; such a parameter is now read as empty (`getParameterByName` in `editor.js`; test: "malformed percent-encoding")
  - [ ] Emptying the query box by hand does not bring back the demo button

### Known risks: # references
Not covered by the WORKSPACE's references between items (REF in `product-development/workspace-ux.md`):
- [ ] `#` numbers that aren't seen as references (`#1[tiab]`, ranges as `#1-#3`) are not rewritten, so they silently point to the wrong line after a move
- [ ] In existing links, and in a strategy pasted from elsewhere, `#1` means item 1, also if it meant another line. A strategy pasted below other items refers to the wrong ones
- [ ] The browser's own undo (Cmd/Ctrl+Z) in a query box or scope edit may not work well after a rewrite, and can bring old numbers back (not tested)
- [x] Moving an item closed the scope edit open in it, and lost what wasn't confirmed: every button now asks about open edits first (ITEM-9)
- [x] Scope edits could be open in several items at once (a click outside an edit only reaches its own item): starting a second one now asks about the first (ITEM-19)
- [ ] Once Undo is no longer possible, a missing reference (`#2?`) can only be retyped
- [ ] Copy full query doesn't check the combined query against a database: length limits and field syntax can still make it invalid
- [ ] A chip's tooltip can't be reached with the keyboard, and only its number and colour link it to its card. Not tested with a real screen reader
- [ ] Apostrophes count as quotes (intended, see Syntax checks): `Crohn's` makes a referenced query "unbalanced", and text between two apostrophes is quoted, so a `#1` in it is no reference
- [ ] After over 100 changes in 10 seconds in Safari the link lags behind; a reload in that time gives an older, but consistent, list
- [x] WebKit can stop loading an item's scripts during quick changes (already so before references). The item loaded again after about 1.5 seconds, and what was typed in it in that time could be lost. It now loads again at once (at most three times), with what was typed in its query box. That WebKit stops the loads is not fixed

### Testing
- [x] Add EDITOR edge-case tests: `playwright/editor-edge-cases.spec.ts`
- [x] Remove `playwright/example.spec.ts`, after moving its tests:
  - "Medsyntax has title": already covered by `editor-controls.spec.ts` (exact title) and `editor-sharing.spec.ts`
  - "Demo query and custom input render combined medsyntax output" → `editor-scope.spec.ts` ("editing a nested scope in the demo query")
  - "Workspace page loads with its scripts" → `workspace.spec.ts` ("loads its scripts without errors")
- [x] Add tests for the bracket warnings `( )` and `[ ]`: `playwright/editor-warnings.spec.ts`
- [x] Add tests for the other syntax warnings (quotes, duplicate/ambiguous operators): `editor-warnings.spec.ts`
- [x] Add tests for URL sharing (query/title restored from link): `editor-sharing.spec.ts`
- [x] Add tests for copy buttons, clear button and greyscale mode: `editor-controls.spec.ts`
- [x] Add tests for cancelling an edit (click outside the dynamic input): `playwright/editor-scope.spec.ts`
- [x] Add tests for the WORKSPACE: `playwright/workspace.spec.ts`
- [x] Test the database checks of every database and every kind of finding, including proximity without a number (`prox-number`), and the list of databases: `workspace-database.spec.ts`
- [ ] Run Playwright tests in GitHub Actions
- [x] Enable all browsers again: the `chromium` and `firefox` projects in `playwright.config.js` run next to `webkit`
- [x] Refresh `editor-with-warning-chromium-darwin.png` and `editor-with-warning-firefox-darwin.png` (they showed the old double bracket warning)

### Code quality
- [x] Move inline `<script>` blocks from `site/index.html` into separate JS files
- [x] Give generic functions and ids clearer names (`myFunction` → `toggleMenu`, `myForm`/`myRadios` → `#colors` with `color-mode` radios, `myList` → `#item-list`, the copy, demo, clear and help-image ids and handlers, and the parser's `…Function` helpers → `…ToElement`)
- [x] Add an SRI hash to the CDN `<script>`s
- [ ] Remove or reduce commented-out `console.log` calls

### Docs / housekeeping
- [x] Update `README.md` (still said "medsyntaxexperimental"): now with usage of the EDITOR and the WORKSPACE, setup, the dev server, tests, project layout, deployment and licence; `site/workspace/README.md` lost the old heading too (its page link still points to `tedgrm.github.io/medsyntaxexperimental/workspace`)
- [x] Document how `site/workspace/` (MedSyntaxMulti) relates to the main app: a section in `site/workspace/README.md` (items as EDITORs in iframes, messages, what only the WORKSPACE has, links, serving, tests), linked from `README.md`
- [ ] Change the issue link in the WORKSPACE's work-in-progress warning (now `tedoutlook/medsyntaxqa/issues`, temporary) to the final issue page, like the header's "Report an issue" link

### Ideas
- [x] Support more search engine syntaxes (PubMed, Ovid, etc.): the WORKSPACE's database checks
- [ ] Database choice in the EDITOR opened directly
- [ ] Database checks while a scope edit is open (now they follow when the edit is accepted)
- [ ] References in the syntax of the chosen database: Ovid numbers its lines `1`, EBSCO `S1`; the WORKSPACE always writes `#1`
- [ ] The MedSyntax Framework's general operator checks (two operators in a row, an operator without a term, empty brackets), which were left out
- [ ] Undo/redo for scope edits
- [x] New look and better item management in the WORKSPACE: undo for Remove, move, duplicate, collapse (requirements: `product-development/workspace-ux.md`)
- [x] Accessibility: keyboard navigation for the WORKSPACE and its scope editor (requirements: `product-development/keyboard-navigation.md`)
- [ ] Test the WORKSPACE with a real screen reader (VoiceOver, NVDA)
- [x] Minimal view for the WORKSPACE: a Full · Minimal switch in the header; minimal hides every button that changes the list, keeps queries and titles editable, and is stored in the link as `view=minimal` (requirements: `product-development/workspace-minimal-view.md`)
