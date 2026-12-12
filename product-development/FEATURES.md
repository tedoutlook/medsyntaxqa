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
- Menu with contact, issues, licence, the MedSyntax Framework, the WORKSPACE and PicoMedSyntax, the MedSyntax Framework and the WORKSPACE also as links next to the menu button (not in items); the WORKSPACE header links to www.medsyntax.org (as "MedSyntax Editor"), the MedSyntax Framework and the issues

## Syntax checks (warnings)
- Unbalanced `(` / `)` brackets
- Unbalanced `[` / `]` brackets
- Odd number of quote signs. Apostrophes count as single quotes, on purpose: `Crohn's disease` gets this warning, and in `Crohn's AND Parkinson's` the text between them is quoted
- Duplicate `OR` / `AND` operators
- `AND`, `OR` or `NOT` without a search term before or after it (`AND heart`, `heart AND OR lung`, `(heart OR)`). At the very end of the query only once the query box is left, not while typing. Not `AND NOT`, which is right in Scopus (see Database checks), nor a word with a field tag (`OR[tiab]`)
- Ambiguous mixing of `AND` and `OR` at the same bracket level

### Database checks (WORKSPACE only)
- One database for the whole WORKSPACE, chosen in its header: PubMed, Embase, Ovid, CINAHL (EBSCO), MEDLINE (EBSCO), PsycINFO (Ovid), PsycINFO (EBSCO), Cochrane Library, Web of Science, Scopus or Europe PMC. Saved in the link (after the `#`) as `db=<id>`; "No database" (the default, and every link without `db`) runs no checks and leaves `db` out of the link
- Each item checks its query against it, with one warning per kind and the spot in the query: syntax from another database, unknown field codes, wildcards the database doesn't have, proximity without a number, `AND NOT` (Scopus) versus `NOT`, lower-case operators in PubMed, a missing field tag in Web of Science (not for a query with references)
- Ported from the "database choice" of the MedSyntax Framework (the `Medsyntax-Framework` branch of mrgtverleg-lgtm/MedsyntaxQA): `site/scripts/databases.js`, shown by `site/scripts/editor/item-database.js`

## Scope-driven editor
- Hover over the visualisation to pick the scope of an edit (highlighted)
- Click to open a dynamic input field for that scope
- `Enter` confirms the edit; clicking outside cancels it
- A button pressed while a scope edit is open first asks about it: Accept edit, Discard edit or Keep editing (`unfinished-edit.js`; in the WORKSPACE for every item with an open edit)
- In the WORKSPACE only one scope edit is open at a time: starting one in another item, or typing in an empty item's input, first asks about the open one with the same dialog (ITEM-19; tests: `workspace-one-scope-edit.spec.ts`)
- Animated demo GIF and quick guide in the help modal

## Sharing
- Query and title are compressed (LZString) into the URL, so links are shareable
- Loading a URL restores the query and title
- What you type before the scripts have loaded stays, unless the link has a query or title itself
- The EDITOR writes its link 200 ms after the last key, as one Back step, or at once when you leave the field, finish an action, copy the link or leave the page
- Copy-query and copy-link buttons (clipboard)

## WORKSPACE (MedSyntaxMulti)
- A list of queries (items), each an embedded EDITOR, kept in one shareable link: after its `#`, which the browser never sends to the server, so a long WORKSPACE no longer gives a 414 or 431 when it is opened or reloaded; all items compressed once together, so links are 2 to 3 times shorter than before. Links from before (the items in the query string) keep opening and are rewritten
- Old links keep opening: frozen links of every format the EDITOR and the WORKSPACE ever wrote are tested (`unit/cases/links.json`, `unit/links.test.js`, `playwright/links-compatibility.spec.ts`)
- A work-in-progress warning (experimental v0.2, links may not open in later versions) as a modal, once per browser tab; the "v0.2 · work in progress" link in the header shows it again. It links to the GitHub issues (for now `tedoutlook/medsyntaxqa/issues`), and has a 🦀 in its title
- Add, duplicate, move, collapse, clear the query, and remove (after a confirmation) with Undo, without disturbing other items
- New workspace: opens an empty WORKSPACE in a new tab
- Edit, copy and clear query in the card header; the card's buttons are icons (Lucide) with their text in tooltips, without a More menu
- The classic look of the EDITOR (light grey, whitesmoke, Tahoma, dark orange hover) with a charcoal accent, also in dark mode, where the visualisation and an empty item's input are on dark paper
- Title per item in its card header, and a Show example button with four PICO queries while every item is clear
- Items and the header fill the width of the window, also when zoomed out (no maximum width)
- Number and colour per item; a dropdown for light (the default), dark, greyscale or system colours, next to the database choice, remembered in the browser
- The query box shows while editing; otherwise only the visualisation
- An empty item has no query box but the scope editor's input: Enter enters the query, Escape, Tab or a click outside cancels, unbalanced brackets or quotes keep it open (tests: `workspace-empty-item.spec.ts`)
- Opening the page or loading an example leaves nothing selected; a number key or Tab starts keyboard navigation
- Keyboard navigation through items and scopes, and scope editing without a mouse
- 9 item colours (badge and card border), contrasting with their neighbours and repeating after item 9, so the digit keys 1–9 each pick a different colour
- "Scope editor manual" fold-out below "Keyboard keys manual" in the header: the EDITOR's animated manual (`medsyntax_demo_1.gif`) and a three-step quick guide
- Selecting an item selects its whole query as a scope; Enter edits it in the scope editor
- The keyboard marker has dashes and a glow in the item's colour; the glow pulses when the selection moves
- The query that the keyboard selects is centered in the viewport
- Typing a query's number selects it, from anywhere except a text field (can be limited to navigation mode)
- Combine items: `#1 AND (#3 OR #7)` refers to other items, as coloured chips. References follow their item when items are moved, added or removed; Copy full query copies the combined query, and Show a multiline search example shows how
- References in the syntax of the chosen database: Ovid (and PsycINFO via Ovid) writes `1`, EBSCO `S1`, the others `#1`. `#1` is seen as a reference in every database. Choosing a database with another form rewrites the references in every item (and ends a pending Undo); renumbering and the multiline example use the database's form. A `#1` typed in Ovid or EBSCO is a red chip with a warning ("Ovid writes a reference as 1") and blocks Copy full query, until renumbering, opening the link or another database rewrites it. In Ovid a bare number is a reference only if neither neighbour is a plain word: `1 OR 2`, `(1 AND diabetes)`, `1 adj3 2` and `limit 1 to english` are, `type 2 diabetes` is not (a `#1` between words stays `#1` when Ovid is chosen). In every database a comma or semicolon right after a reference (`#1, #2`) makes it none, with a hint to write OR or AND (tests: `workspace-reference-syntax.spec.ts`)
- Items without a title and query are dropped on reload
- A View switch in the header, Full or Minimal: minimal hides every button that changes the list (card buttons, Add, examples, Undo), expands collapsed items and keeps queries and titles editable. Saved in the link (after the `#`) as `view=minimal`; every link without it opens in full (tests: `workspace-minimal-view.spec.ts`)
- A collapsible section "Links, colours & help" in the header with the tool links, Colours, Keyboard keys manual and Scope editor manual; View, Database and "Report an issue" stay visible. Collapsed for a new visitor, then remembered in the browser, like its two help panels; Escape inside it collapses it (tests: `workspace-header-section.spec.ts`)

## Embedding
- iframe-resizer support for embedding in other pages

## Tooling
- jQuery fallbacks in the EDITOR and WORKSPACE: code.jquery.com, then jsDelivr, then cdnjs, then a local copy; the CDN files are checked with an SRI hash
- Playwright end-to-end tests (`npm run pw-test`, `npm run pw-test-ui`), also as Claude Code skills (`/.pw-test-chromium`, `/.pw-test-all`, `/.pw-test-gui`, `/.pw-codegen`, `/.pw-report`)
- Property-based testing of the EDITOR with Bombadil (`npm run bombadil`, `bombadil/editor.spec.ts`): random clicks, typing, scope edits, Back, Forward and Reload, with checks for script errors, one scope edit at most, and a link that keeps up with the query. Also of the WORKSPACE (`npm run bombadil-workspace`, `bombadil/workspace.spec.ts`), with its items: one scope edit at most in all items, always an item, badges numbered in order, and a link that keeps up with every item's query and title
- A build of the site on the Desktop, to upload to another web server by hand (Claude Code skill `/.build-desktop`, which runs `deploy/build.sh`)
- Claude Code hooks that report how long each shell command took (`.claude/settings.json`, needs `jq`)
- GitHub Pages deployment via `.github/workflows/static.yml` (publishes only `site/`, with the commit in the names of scripts, stylesheets and item pages, so browsers don't mix files of two versions, also in a WORKSPACE that stays open: `deploy/`)
- The WORKSPACE asks to reload when the page of an item is gone (a tab that has been open for more than 10 deploys); queries are kept
- Qodana code analysis config
- `site/workspace/`: MedSyntaxMulti experimental version (v0.2), see WORKSPACE above

---

## TODO

### Known risks: # references
Not covered by the WORKSPACE's references between items (REF in `product-development/workspace-ux.md`):
- [ ] `#` numbers that aren't seen as references (`#1[tiab]`, ranges as `#1-#3`) are not rewritten, so they silently point to the wrong line after a move
- [ ] In existing links, and in a strategy pasted from elsewhere, `#1` means item 1, also if it meant another line. A strategy pasted below other items refers to the wrong ones
- [ ] The browser's own undo (Cmd/Ctrl+Z) in a query box or scope edit may not work well after a rewrite, and can bring old numbers back (not tested)
- [ ] Once Undo is no longer possible, a missing reference (`#2?`) can only be retyped
- [ ] Copy full query doesn't check the combined query against a database: length limits and field syntax can still make it invalid
- [ ] A chip's tooltip can't be reached with the keyboard, and only its number and colour link it to its card. Not tested with a real screen reader
- [ ] Apostrophes count as quotes (intended, see Syntax checks): `Crohn's` makes a referenced query "unbalanced", and text between two apostrophes is quoted, so a `#1` in it is no reference
- [ ] A link of the EDITOR opened directly still has its query and title in its query string: one whose compressed query and title pass about 8 KB (GitHub Pages; 16 KB on `server.js`) gets a 414 or 431. In the WORKSPACE, items have them after the `#`
- [ ] After over 100 changes in 10 seconds in Safari, or 200 in Chrome, the link lags behind until the browser allows a change again (`createLinkWriter` retries every second); a reload in that time gives an older, but consistent, list
- [ ] WebKit can stop loading an item's scripts during quick changes; the item now loads again at once (at most three times), but why WebKit stops the loads is not fixed

### Testing
- [ ] Run Playwright tests in GitHub Actions
- [ ] Bombadil: more properties for the EDITOR and the WORKSPACE (warnings that match the query, Back and Forward restoring the query)
- [ ] Bombadil: more exploration in parallel, with the experimental `bombadil browser fuzz` (`--parallelism`, `--swarm`, short runs with `--time-limit-run`; `bombadil browser shrink` for a failing trace). First a trial by hand (EDITOR at parallelism 4, WORKSPACE at 3, 10 minutes each, nothing else running): CPU and memory, false timing violations (`linkFollowsItems`), whether `--reproduce` still replays. Then npm scripts `bombadil-fuzz` and `bombadil-fuzz-workspace` (the current scripts stay for `/.test-everything`), traces in a git-ignored folder, maybe a skill `/.bombadil-fuzz`, and CLAUDE.md updated. Not part of `/.test-everything`. To decide: how long a run (10 or 30 minutes, overnight), and both pages or the WORKSPACE first
- [ ] Update the test tools every week, by force: Playwright (`playwright`, `@playwright/test`, and its browsers with `npx playwright install`), Bombadil (`@antithesishq/bombadil`) and the unit-test runner, which is Node's own `node --test` (so the Node version: pin it, for example in `.nvmrc` or `engines`). Something that doesn't wait for us to remember: for example Dependabot (`.github/dependabot.yml`, weekly, for npm) opening pull requests, or a weekly scheduled workflow or task that updates them, runs `/.test-everything` and stops (or warns) while a tool is more than a week behind. Mind the screenshot baselines (new browsers can change them) and Bombadil's experimental commands. To decide: pull requests to merge by hand, or a check that blocks until updated

### Code quality
- [ ] Remove or reduce commented-out `console.log` calls

### Architecture
The open points of the JavaScript's structure. The details are in [Open points](architecture-plan.md#open-points) of the architecture plan; when one is done, update both lists.

- [ ] Split `editor/item-keyboard.js` into the keyboard tree, its marker and the scope edits of an item
- [ ] Split `workspace/workspace.js`, still the whole view of the WORKSPACE, into modules
- [ ] Remove the copy of the structure rules of `core/rules/` in `references.js` (`hasUnbalancedSyntax`)
- [ ] Replace the objects around the exports (`MedsyntaxParser`) with plain named exports, file by file

### Docs / housekeeping
- [ ] Change the issue link in the WORKSPACE's work-in-progress warning (now `tedoutlook/medsyntaxqa/issues`, temporary) to the final issue page, like the header's "Report an issue" link

### Ideas
- [ ] Database choice in the EDITOR opened directly
- [ ] Database checks while a scope edit is open (now they follow when the edit is accepted)
- [ ] The MedSyntax Framework's check for empty brackets, which was left out
- [ ] Undo/redo for scope edits
- [ ] Test the WORKSPACE with a real screen reader (VoiceOver, NVDA)
