# Backlog

What is still to do for MedSyntax (EDITOR) and MedSyntaxMulti (WORKSPACE). Tick an item off (or remove it) when it is done, and add the finished feature to [FEATURES.md](FEATURES.md).

Items are grouped by priority: **Now**, **Next** and **Later**. The order within a group is the ranking, so to change a priority, move the line. Each item starts with a category:

- `[references]`: known risks of the WORKSPACE's references between items, not covered by REF in [WORKSPACE-UX.md](WORKSPACE-UX.md)
- `[feature]`: a new feature that has been decided on
- `[performance]`, `[testing]`, `[code]`, `[docs]`, `[idea]`
- `[architecture]`: the open points of the JavaScript's structure. The details are in [Open points](ARCHITECTURE-PLAN.md#open-points) of the architecture plan; when one is done, update both lists

## Now
- [ ] [feature] Usage statistics for the MedSyntax Framework: [its pull request](https://github.com/mrgtverleg-lgtm/MedsyntaxQA/pull/2) waits for mrgtverleg-lgtm to agree and merge it. The EDITOR and the WORKSPACE are counted since 2026-12-30. What is still open in Matomo itself is in [MATOMO.md](MATOMO.md#install-matomo-by-hand)
- [ ] [feature] WORKSPACE: a combined minimal and print view, for working on the queries without clutter and for use in scientific articles (a figure or an appendix). It shows only each item's number, title and visualised query, without the card buttons, and is readable in black and white. Titles and queries can still be edited in it, as in the earlier minimal view ([WORKSPACE-MINIMAL-VIEW.md](WORKSPACE-MINIMAL-VIEW.md), replaced by rows). Printed, the header, notices and everything else that is only for editing are left out too. In the link, `view=minimal` opens this view again and `view=rows` opens rows (now `view=minimal` opens rows, ROW-9 in [WORKSPACE-COMPACT-LAYOUT.md](WORKSPACE-COMPACT-LAYOUT.md)); cards stay the default, without `view`. So it is a third choice in View: Cards, Rows, Minimal. Links to rows made before this change open in minimal. The EDITOR doesn't get this view. The output is a PDF, made with the browser's own print (print CSS); a long strategy continues on the next page. The chosen database and the items' warnings are printed too
- [ ] [references] `#` numbers that aren't seen as references (`#1[tiab]`, ranges as `#1-#3`) are not rewritten, so they silently point to the wrong line after a move
- [ ] [performance] Diagnose excessively long tasks while a user runs the software and edits queries (EDITOR and WORKSPACE): find what blocks the page and why, e.g. with the browser's performance profiler and long queries or many items. `infra/timing-marks.js` and the timing tests (`playwright/timing.spec.ts`) already measure some waits
- [ ] [code] Decide whether every full stop right after a field code, group or quote is a field, not only the first one in the query. Now `(heart/exp.) AND (lung/exp.)` shows the first full stop as a field and the second as a search term (`splitFirstFullStop` in `core/parser.js`, which describes it that way). No test covers a second full stop yet: add a case to `unit/cases/editor.json` once decided
- [ ] [code] Decide whether one stray bracket should also give warnings about the other kind. Now `(heart [ lung)` misses only a `]`, but the EDITOR also warns about the round brackets, which are a pair (`orderProblems` in `core/rules/brackets.js` takes it for interleaved brackets, as in `([)]`). The case "an unpaired [ inside a group leaves the group" in `unit/cases/editor.json` leaves its warnings out: add them once decided

## Next
- [ ] [code] WORKSPACE: find out why an item's iframe can keep its old height after the page in it gets smaller. Seen once, in a Bombadil fuzz of 2026-12-29 (`itemsFitTheirFrames`): 21px too high for over 5 seconds after Clear query, in a list of 23 items; neither iframe-resizer nor `itemResized` corrected it. About 960 clears in Chromium did not reproduce it. The empty line that made that item higher is gone, but the missed resize itself is not explained
- [ ] [references] In existing links, and in a strategy pasted from elsewhere, `#1` means item 1, also if it meant another line. A strategy pasted below other items refers to the wrong ones
- [ ] [references] The browser's own undo (Cmd/Ctrl+Z) in a query box or scope edit may not work well after a rewrite, and can bring old numbers back (not tested)
- [ ] [references] Copy full query doesn't check the combined query against a database: length limits and field syntax can still make it invalid
- [ ] [references] Apostrophes count as quotes (intended, see Syntax checks): `Crohn's` makes a referenced query "unbalanced", and text between two apostrophes is quoted, so a `#1` in it is no reference
- [ ] [references] WebKit can stop loading an item's scripts during quick changes; the item now loads again at once (at most three times), but why WebKit stops the loads is not fixed. That retry (`repairItem` in `workspace/workspace.js`) only runs at the iframe's load event. Seen once, on 2026-12-30 (M14, seed 1, in `workspace-references.spec.ts`, a full run): an item with its page but without its scripts still showed "Loading…" after 5 seconds, so probably no load event came. Then the user waits 20 seconds for "This query didn't load." and its Reload button; the query is kept. 25 repeats of that test did not reproduce it. Possible fix: also load an item again when it isn't ready after a few seconds, but not one that is only slow (a slow connection)
- [ ] [testing] Run Playwright tests in GitHub Actions. Leave out the timing tests (`npm run pw-timing`) until they are calibrated on its runners: their budgets hold on the machine in `calibratedOn` (`playwright/timing-budgets.ts`) only
- [ ] [architecture] Remove the copy of the structure rules of `core/rules/` in `references.js` (`hasUnbalancedSyntax`)
- [ ] [code] Act on the code map's findings (`npm run code-map`): `hosts/standalone-host.js` importing `editor/link-state.js` (a host reaching up into the EDITOR), 4 functions nobody calls, 23 calls it can't follow and 9 it guesses
- [ ] [testing] Type-check the TypeScript tests too (`playwright/`, `bombadil/`): they are left out of `npm run typecheck`, and Playwright strips their types without checking them
- [ ] [code] Bring the functions over the cognitive and cyclomatic limits of `npm run code-quality` down, as planned in [COMPLEXITY-PLAN.md](COMPLEXITY-PLAN.md): the top-level code of `workspace/workspace.js` (cognitive 36, cyclomatic 45; it counts every callback registered there), `syntaxSpans` in `databases.js` (27), `parseCsv` in `workspace/workspace-file.js` (26), `MedsyntaxParser.pairBrackets` in `core/parser.js` (25), `setUpItemKeyboard` in `editor/item-keyboard.js` (23), and 7 smaller ones
- [ ] [docs] Change the issue link in the WORKSPACE's work-in-progress warning (now `tedoutlook/medsyntaxqa/issues`, temporary) to the final issue page, like the header's "Report an issue" link
- [ ] [idea] Test the WORKSPACE with a real screen reader (VoiceOver, NVDA)
- [ ] [testing] Import and export: files saved by a real Excel (Dutch and English, Windows and Mac) as fixtures in `playwright/fixtures/`; the tests now make the encodings themselves
- [ ] [testing] Import and export: a timing scenario in `playwright/timing.spec.ts` for the items getting ready after an import (the 28-line Embase strategy), with its budget calibrated
- [ ] [testing] Test in the WORKSPACE that opening a link that differs only after the `#`, in the same tab, shows the new link's items, database and view. The page reloads for it (`hashchange` in `workspace/workspace.js`), but no test covers that: `reopenWithLinkParams` goes through `about:blank`. The EDITOR has such a test (`editor-sharing.spec.ts`)
- [ ] [testing] Bombadil: warnings that match the query beyond brackets and quotes
- [ ] [idea] A Medsyntax MCP server that visualises a query in real time while you edit it in an AI assistant, for instance Claude: the syntax visualisation and warnings show in the chat and follow each change. To decide: how it shows (e.g. an MCP Apps view; check which hosts render one and whether it can update while the query is still being written), where the server runs (local or hosted; the site itself is static), one-way or also scope edits in the view that go back to the chat, and reuse of `core/` and `ui/render-tree.js`

## Later
- [ ] [references] Once Undo is no longer possible, a missing reference (`#2?`) can only be retyped
- [ ] [references] A chip's tooltip can't be reached with the keyboard, and only its number and colour link it to its card. Not tested with a real screen reader
- [ ] [references] After over 100 changes in 10 seconds in Safari, or 200 in Chrome, the link lags behind until the browser allows a change again (`createLinkWriter` retries every second); a reload in that time gives an older, but consistent, list
- [ ] [code] Remove or reduce commented-out `console.log` calls
- [ ] [architecture] Split `editor/item-keyboard.js` into the keyboard tree, its marker and the scope edits of an item
- [ ] [architecture] Split `workspace/workspace.js`, still the whole view of the WORKSPACE, into modules
- [ ] [architecture] Replace the objects around the exports (`MedsyntaxParser`) with plain named exports, file by file
- [ ] [databases] Ichushi-Web: have someone with access try the open questions in [ICHUSHI-WEB.md](ICHUSHI-WEB.md) and a few real strategies, then remove the experimental mark
- [ ] [databases] Look up the headings of the example searches (`site/scripts/workspace/examples.js`) that no published strategy confirmed, and write them as headings there if they exist (they are searched as text now): all those of the APA Thesaurus and Ichushi-Web, `interpersonal communication` and `interdisciplinary communication` in Emtree, `Communication` and `Multidisciplinary Care Team` in CINAHL
- [ ] [idea] Database choice in the EDITOR opened directly
- [ ] [idea] Database checks while a scope edit is open (now they follow when the edit is accepted)
- [ ] [idea] The MedSyntax Framework's check for empty brackets, which was left out
- [ ] [idea] Undo/redo for scope edits
