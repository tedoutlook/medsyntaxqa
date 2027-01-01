# Features

Medsyntax is a syntax assistant for (medical) search engine queries with a scope-driven editor.

## Query input
- Query title field and query text area (auto-resizing)
- Clear button to reset the query
- Demo button that loads an example query
- Clean-up of the input: a space between AND, OR or NOT and a bracket wherever they meet, with the operator in uppercase (`x and(y)` becomes `x AND (y)`). On purpose also inside quotes and words: `"heart AND(lung)"`, `(door)ORAL drug` and `FOR(heart)` get a space too

## Syntax visualisation
- Live parsing and rendering of the query into a nested visual structure, also for text that comes in without key presses (pasted from the menu, dropped, dictated, autocorrected); not while an input method composes a character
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
- One database for the whole WORKSPACE, chosen in its header: PubMed, Embase, Ovid, CINAHL (EBSCO), MEDLINE (EBSCO), PsycINFO (Ovid), PsycINFO (EBSCO), Cochrane Library, Web of Science, Scopus, Europe PMC or Ichushi-Web (experimental, see below). Saved in the link (after the `#`) as `db=<id>`; "No database" (the default, and every link without `db`) runs no checks and leaves `db` out of the link
- Each item checks its query against it, with one warning per kind and the spot in the query: syntax from another database, unknown field codes, wildcards the database doesn't have, proximity without a number, `AND NOT` (Scopus) versus `NOT`, lower-case operators in PubMed, a missing field tag in Web of Science (not for a query with references)
- The visualisation shows the operators of the chosen database as operators: `adj`, `adj3` and `/freq=3` (Ovid), `N3` and `W3` (EBSCO), `NEAR` and `NEXT` without a number (Cochrane), `NEAR` without a number and `SAME` (Web of Science), and `AND NOT` as one operator (Scopus). In another database, without a database and in an EDITOR opened directly they are plain words. Operators with a slash and a number (`NEAR/3`, `W/3`) show everywhere
- Warnings for a proximity operator without its number: `N` or `W` between two terms (EBSCO), `W` or `PRE` (Scopus), `NEAR` or `NEXT` (Embase), not for an initial in an author field; for `/freq=` without a number, and for `/freq=3` outside Ovid
- **Ichushi-Web (experimental, work in progress)**: checks and drawing based on its official help, not tried in Ichushi-Web itself. Field tags (`糖尿病/TH`), limits (`PT=総説`), exact match (`[山田太郎]/AU`) and DOIs are checked. Full-width syntax becomes half-width when an action is finished. `*`, `+` and `-` between spaces are drawn as AND, OR and NOT, and a space between search terms as a lighter AND; they count for the warning about AND and OR without brackets ([ICHUSHI-WEB.md](ICHUSHI-WEB.md); tests: `workspace-ichushi.spec.ts`)
- Ported from the "database choice" of the MedSyntax Framework (the `Medsyntax-Framework` branch of mrgtverleg-lgtm/MedsyntaxQA): `site/scripts/databases.js`, shown by `site/scripts/editor/item-database.js`

## Scope-driven editor
- Hover over the visualisation to pick the scope of an edit (highlighted)
- Click to open a dynamic input field for that scope
- `Enter` confirms the edit; clicking outside cancels it
- A button pressed while a scope edit is open first asks about it: Accept edit, Discard edit or Keep editing (`unfinished-edit.js`; in the WORKSPACE for every item with an open edit)
- In the WORKSPACE only one scope edit is open at a time: starting one in another item, or typing in an empty item's input, first asks about the open one with the same dialog (ITEM-19; tests: `workspace-one-scope-edit.spec.ts`)
- Animated demo GIF and quick guide in the help modal

## Sharing
- Query and title are compressed (LZString) into the URL, so links are shareable. They are after the `#` (`index.html#query=…&querytitle=…`), which the browser never sends to the server, so a long query no longer gives a 414 or 431. Links from before December 2026 (`?query=…`) keep opening and are rewritten at once, without a Back step. A link that differs only after the `#`, pasted into the address bar, shows its query without loading the page
- Loading a URL restores the query and title
- What you type before the scripts have loaded stays, unless the link has a query or title itself
- The EDITOR writes its link 200 ms after the last key, as one Back step, or at once when you leave the field, finish an action, copy the link or leave the page
- Copy-query and copy-link buttons (clipboard)

## WORKSPACE (MedSyntaxMulti)
- A list of queries (items), each an embedded EDITOR, kept in one shareable link: after its `#`, which the browser never sends to the server, so a long WORKSPACE no longer gives a 414 or 431 when it is opened or reloaded; all items compressed once together, so links are 2 to 3 times shorter than before. Links from before (the items in the query string) keep opening and are rewritten
- Old links keep opening: frozen links of every format the EDITOR and the WORKSPACE ever wrote are tested (`unit/cases/links.json`, `unit/links.test.js`, `playwright/links-compatibility.spec.ts`)
- A work-in-progress warning (experimental v0.2, links may not open in later versions) as a modal, once per browser tab; the "v0.2 · work in progress" link in the header shows it again. It links to the GitHub issues (for now `tedoutlook/medsyntaxqa/issues`), and has a 🦀 in its title
- Add, duplicate, move, collapse, clear the query, and remove (after a confirmation) with Undo, without disturbing other items. A collapsed item keeps only Expand, Move up, Move down, Add and Remove
- New workspace: opens an empty WORKSPACE in a new tab
- Edit, copy and clear query in the card header; the card's buttons are icons (Lucide) with their text in tooltips, without a More menu
- The classic look of the EDITOR (light grey, whitesmoke, Tahoma, dark orange hover) with a charcoal accent, also in dark mode, where the visualisation and an empty item's input are on dark paper
- Title per item in its card header, as wide as its text (at least 200px, at most the space left of the buttons, which stay on the right; a browser without CSS `field-sizing` keeps the full width), and, while every item is clear, a Show example button with four PICO queries and a Show a multiline search example button with nine. Both are written in the syntax of the chosen database, with its own subject headings where they are confirmed; without a database they are PubMed's (`site/scripts/workspace/examples.js`)
- Items and the header fill the width of the window, also when zoomed out (no maximum width)
- Number and colour per item; a dropdown for light (the default), dark, greyscale or system colours, next to the database choice, remembered in the browser
- The query box shows while editing; otherwise only the visualisation. It is as wide as the item and as high as its text (tests: `workspace-ux.spec.ts`)
- An empty item has no query box but the scope editor's input: Enter enters the query, Escape, Tab or a click outside cancels, unbalanced brackets or quotes keep it open (tests: `workspace-empty-item.spec.ts`)
- Opening the page or loading an example leaves nothing selected; a number key or Tab starts keyboard navigation
- Keyboard navigation through items and scopes, and scope editing without a mouse
- "Skip to queries", the first Tab stop, visible only with the focus, goes to query 1
- 9 item colours (badge and card border), contrasting with their neighbours and repeating after item 9, so the digit keys 1–9 each pick a different colour
- "Scope editor manual" fold-out below "Keyboard keys manual" in the header: the EDITOR's animated manual (`medsyntax_demo_1.gif`) and a three-step quick guide
- Selecting an item selects its whole query as a scope; Enter edits it in the scope editor
- The keyboard marker has dashes and a glow in the item's colour; the glow pulses when the selection moves
- The query that the keyboard selects is centered in the viewport
- Typing a query's number selects it, from anywhere except a text field (can be limited to navigation mode)
- Combine items: `#1 AND (#3 OR #7)` refers to other items, as coloured chips. References follow their item when items are moved, added or removed; Copy full query copies the combined query, and Show a multiline search example shows how
- References in the syntax of the chosen database: Ovid (and PsycINFO via Ovid) writes `1`, EBSCO `S1`, the others `#1`. `#1` is seen as a reference in every database. Choosing a database with another form rewrites the references in every item (and ends a pending Undo); renumbering and the multiline example use the database's form. A `#1` typed in Ovid or EBSCO is a red chip with a warning ("Ovid writes a reference as 1") and blocks Copy full query, until renumbering, opening the link or another database rewrites it. In Ovid a bare number is a reference only if neither neighbour is a plain word: `1 OR 2`, `(1 AND diabetes)`, `1 adj3 2` and `limit 1 to english` are, `type 2 diabetes` is not (a `#1` between words stays `#1` when Ovid is chosen). In every database a comma or semicolon right after a reference (`#1, #2`) makes it none, with a hint to write OR or AND (tests: `workspace-reference-syntax.spec.ts`)
- Items without a title and query are dropped on reload
- At most ten queries load at the same time; the others wait for their turn from top to bottom, with their query in the card, and the one the user goes to loads at once. With a hundred at once, Chromium refused thousands of requests and some queries didn't load; now 101 are ready in about 2 seconds on the development machine (`load-queue.js`; tests: `load-queue.test.js`, `workspace-loading.spec.ts`, `100 queries at once` in `workspace-import-export.spec.ts`)
- Each card shows "Loading…" with a spinner while its EDITOR loads (opening, reloading, adding, duplicating, moving, a retry), only once that takes longer than 300 ms; the spinner stands still with reduced motion. A card that doesn't load (after the three retries, after 20 seconds, or when its page is gone) says "This query didn't load." with a Reload page button; an EDITOR that arrives later after all replaces the message. A card whose item has a query shows that query at once, as plain text under the status (never HTML, hidden from screen readers), so it never shows an empty query box whose typed text the start-up would overwrite; the spinner joins after 300 ms, and a long query is cut off with a fade. An empty item has no cover in its first 300 ms, and what is typed in it then is kept. When Back or Forward restores the WORKSPACE from the browser's back/forward cache, an item that loaded meanwhile is made ready, and one still loading loads again with its waits from the start, so the time in the cache never makes a card say it didn't load (tests: `workspace-loading.spec.ts`, `script-loading.spec.ts`)
- A View switch in the header, Cards or Rows. In rows a query is one row: number and title with all buttons under them, and the query beside them, in columns that line up; below 800px the query is below them. The title field has the same width in every row, and a long title wraps. Saved in the link (after the `#`) as `view=minimal`, the name of the view without buttons that rows replaced; every link without it opens in cards (tests: `workspace-rows-view.spec.ts`)
- Compact cards: buttons of 24px, 14px text and thin lines, with the item's colour as an edge on the left; a one-line query takes 66px (tests: `workspace-ux.spec.ts`)
- The header is a toolbar: from 1366px wide the name, View, Database and the toggle of the section below are on one row (tests: `workspace-header-section.spec.ts`)
- A collapsible section "Links, colours, import/export & help" in the header with the tool links, Colours, Keyboard keys manual and Scope editor manual; View, Database and "Report an issue" stay visible. Collapsed for a new visitor, then remembered in the browser, like its two help panels; Escape inside it collapses it (tests: `workspace-header-section.spec.ts`)
- Export and import (in the header section): all queries, with the database, to a CSV file for Excel (semicolons for Dutch and most European Excels, commas for English) or a JSON file, with a file name to edit; Import reads either (UTF-8, Windows-1252 or UTF-16, any of the three delimiters) and asks Append or Replace all, and which database to keep when the file's differs. References in appended queries follow them to their new numbers. A file that can't be imported changes nothing and says why ([WORKSPACE-IMPORT-EXPORT.md](WORKSPACE-IMPORT-EXPORT.md))

## Embedding
- iframe-resizer support for embedding in other pages

## Usage statistics
- Visits to the EDITOR and the WORKSPACE, and a few actions (copy, demo, add query, database, export, import), counted in our own Matomo without cookies (`site/scripts/infra/usage.js`, [MATOMO.md](MATOMO.md)). Queries, titles, files and links are never sent. Live since 2026-12-30
- A privacy page (`site/privacy.html`) with an opt-out, linked from the footer of the EDITOR and the WORKSPACE, which says that visits are counted (items show no footer). Do Not Track and Global Privacy Control count as an opt-out

## Tooling
- jQuery fallbacks in the EDITOR and WORKSPACE: code.jquery.com, then jsDelivr, then cdnjs, then a local copy; the CDN files are checked with an SRI hash
- Playwright end-to-end tests (`npm run pw-test`, `npm run pw-test-ui`), also as Claude Code skills (`/_pw-test-chromium`, `/_pw-test-all`, `/_pw-test-gui`, `/_pw-codegen`, `/_pw-report`)
- Property-based testing of the EDITOR with Bombadil (`npm run bombadil`, `bombadil/editor.spec.ts`): random clicks, typing, scope edits, Back, Forward and Reload, with checks for script errors, one scope edit at most, and a link that keeps up with the query. Also of the WORKSPACE (`npm run bombadil-workspace`, `bombadil/workspace.spec.ts`), with its items: one scope edit at most in all items, always an item, badges numbered in order, and a link that keeps up with every item's query and title
- Liveness properties in both Bombadil specs (`bombadil/liveness.ts`): the view catches up, within generous bounds (at least 5 times the worst seen, except for an item getting ready: the WORKSPACE itself gives up after 20 s), so a failure means "stuck", not "slow". The visualisation, the bracket and quote warnings and the link catch up with the query (3 s; EDITOR), and in the WORKSPACE the link follows every item, each item looks like its card (colour, theme, label), its reference chips have the colours of their items, its database warnings follow `db` (5 s), every item gets ready or says it didn't load (25 s), no card fails against the dev server, and a ready item never drops back to not ready by itself. A wait ends at Back, Forward or Reload, and the new page gets a new one from the first state Bombadil records on it. The look of items and their chips also stays right for a second once right, so no late message overwrites a newer view
- More Bombadil properties for what users count on: a reload keeps every query and title, an open scope edit changes nothing yet (both pages), the link follows the database, the view and the EDITOR's title, each item's frame gets as high as its page, the WORKSPACE never scrolls sideways at any width around its layout limits, a key never loses the focus, and a reference only shows a problem for a reason. Each was tried against a copy of the site with a mistake in it
- Bombadil acts more like a user (`bombadil/generators.ts`): whole queries without mistakes, so scope edits open often, text pasted with line breaks and curly quotes, keyboard navigation, Undo after Remove (the list must come back exactly), double clicks on the buttons that change the list, and links of every older format
- Six more kinds of Bombadil properties: Copy full query works when nothing is wrong and is off when a reference has a problem, moving a query back gives the same list, a screen reader hears what was removed, restored or moved, Enter in a scope edit changes only its part, Forward undoes Back, and memory doesn't keep growing (large leaks only)
- Fuzzing of both pages with Bombadil's experimental `bombadil browser fuzz` (`npm run bombadil-fuzz`, `npm run bombadil-fuzz-workspace`, skill `/_bombadil-fuzz`): many short runs, 3 browsers at once, with swarm testing, 5 minutes per page, with the same spec per page as the single runs. Any violation or run error fails it; only the traces of failing runs are kept (`bombadil-traces/`, git-ignored). Part of `/_test-everything`, so of the gate before every push to `main`
- Timing tests in Playwright (`npm run pw-timing`, `playwright/timing.spec.ts`): the pages measure the waits the user notices themselves (`site/scripts/infra/timing-marks.js`), and each is tested normal and heavy (the 28-line Embase strategy) in Chromium, Firefox and WebKit against budgets (`playwright/timing-budgets.ts`): rendering a query (100 ms), writing the EDITOR's link after typing stops (500 ms, of which the app waits 200), an item getting ready (3 s), and `itemState`, `references` and a database change reaching the items (200 ms each). Calibrated with `TIMING_CALIBRATE=1`; part of `/_test-everything`
- A smoke test of the published EDITOR on www.medsyntax.org, run by hand after an upload (`npm run smoke`, skill `/_medsyntax.org-smoke-test`, `playwright/smoke.spec.ts`): load, a query with a warning, a scope edit that fixes it, reload; fails on any error or failed request, and tells which commit is live
- Weekly updates of the test tools: `npm run update-test-tools` updates Playwright and its browsers, Bombadil, StrykerJS and `@types/node`, and checks Node (`.nvmrc`); the skill `/_update-test-tools` does that on a new branch and runs every test and StrykerJS, and the pre-commit hook warns when the last update (`tools/test-tools-updated`) is more than 7 days old
- A build of the site on the Desktop, to upload to another web server by hand (Claude Code skill `/_build-desktop`, which runs `deploy/build.sh`)
- Releases of several features at once (Claude Code skill `/_release`): merges `develop` into `main`, runs every test, publishes the site only when all pass, and makes a tag, a GitHub release and the build to upload by hand
- A code map for refactoring (`npm run code-map`, `tools/code-map/`): one interactive page (`code-map/index.html`, git-ignored, opened from disk) of our own scripts, read with the TypeScript compiler: modules by folder and size, every function with its parameters and their inferred types, every call with the arguments at its call site (a call through a JSDoc type to every function that implements it), the imports, and the messages and direct calls between the WORKSPACE and its items. Findings: import cycles, calls from a lower layer up or between the pages, fan-in and fan-out, exports nobody imports, functions nobody calls, and the calls it can't follow
- A strict type check of all our JavaScript (`npm run typecheck`, also part of `npm run unit-test`): JSDoc types, checked by the TypeScript compiler with `tsconfig.site.json` (the site's scripts and service worker) and `tsconfig.node.json` (unit tests, tools, deploy, dev server). Nothing is built or published from it; the comments ship as they are
- Code-quality metrics per function of our own scripts (`npm run code-quality`, skill `/_code-quality`, `tools/code-quality/`): cognitive complexity (SonarSource), cyclomatic complexity (McCabe), NPath (Nejmeh), nesting and exits, with a limit each; lists the functions over a limit, and with `--compare <ref>` what a change did to them, to measure the effect of a refactor
- Mutation testing of the query logic in `site/scripts/core/` with StrykerJS (`npx stryker run`, `stryker.config.json`): small changes to a copy of the code, to find what the unit tests don't notice. Run by hand, and by the weekly update; about 15 seconds. The pre-commit hook stops a commit when the last run was more than 7 days ago
- Claude Code hooks that report how long each shell command took (`.claude/settings.json`, needs `jq`)
- GitHub Pages deployment via `.github/workflows/static.yml` (publishes only `site/`, with the commit in the names of scripts, stylesheets and item pages, so browsers don't mix files of two versions, also in a WORKSPACE that stays open: `deploy/`)
- The WORKSPACE asks to reload when the page of an item is gone (a tab that has been open for more than 10 deploys); queries are kept
- Qodana code analysis config
- `site/workspace/`: MedSyntaxMulti experimental version (v0.2), see WORKSPACE above

## Offline
- After one visit, the site keeps working when the connection is lost or hangs: items can be added, duplicated and moved, and both pages reloaded (a service worker, `site/sw.js`). Online, a new version shows at once

The TODO list and known risks are in [BACKLOG.md](BACKLOG.md).
