# WORKSPACE compact cards and rows view: plan

Status: **not built**. It adds to [WORKSPACE-UX.md](WORKSPACE-UX.md) and changes [WORKSPACE-MINIMAL-VIEW.md](WORKSPACE-MINIMAL-VIEW.md): the rows view takes the place of the minimal view.

## Goal

The WORKSPACE should show as many queries as an office or scientific application would. Now a one-line query of about 27px takes a card of 107px, and the first card starts at 220px.

- **Part 1, compact cards:** the full view with a header like a toolbar and cards with little padding. Every button stays.
- **Part 2, rows view:** one row per query, with its number, title and query side by side. It replaces the minimal view.

Measured with 14px text, by adding CSS to the real pages in Chromium (a mock-up, not the final design):

| | Now | Compact cards | Rows |
|---|---|---|---|
| Top of the first card, 1366px wide | 220px | 67px | 67px |
| Card with a one-line query | 107px | 65px | 40px |
| Card with nested brackets (two levels) | 135px | 93px | 68px |
| Card with only a title | 144px | 107px | 82px |
| Card with an unbalanced bracket (query box, warning, visualisation) | 240px | 198px | 173px |
| Top of the first card, 375px wide | 292px | 185px | 185px |

With 12 mostly one-line queries at 1366x768, 4 cards are fully visible now. In an earlier mock-up with 13px text and a two-row header it was 9 (compact cards) and 12 (rows).

## Decisions

Proposed; the first three are open questions below.

- The rows view has **no buttons that change the list**, like the minimal view now. Only the arrangement changes.
- Compact cards **replace** the look of the full view. There is no third choice for density.
- The text goes from 15px to **14px**, not 13px.
- The switch reads **Cards · Rows** instead of Full · Minimal.
- The link keeps **`view=minimal`** for the rows view. A new value would add a link format to support forever, and an older version would open it as full. Every existing minimal link opens in rows.
- Both parts are mostly CSS. The elements and their order in the page stay the same, so the Tab order does too, and changing the view still moves and reloads no iframe.
- Items look the same in both views and don't know the view (VIEW-23 stays).
- An EDITOR opened directly doesn't change: item styles stay under `.ws-embedded` in `site/iframe.css` (COMP-2).

## Requirements

### Part 1: compact cards

| ID | Requirement | Priority |
|---|---|---|
| CMP-1 | At 1366px and wider, the wordmark, its line, View, Database and the toggle of the header section are on one row. The buttons above the list are on the next. Narrower, they wrap. | Must |
| CMP-2 | The collapsed header section is as wide as its toggle. Open, it takes the full width below the first row. What is in it, and its remembered state, don't change. | Must |
| CMP-3 | The text next to Database ("No syntax checks for a database") no longer takes space, but still describes the dropdown for screen readers (`aria-describedby`) and is its tooltip. | Should |
| CMP-4 | Card buttons are 24 by 24px (the minimum of WCAG 2.2 AA, 2.5.8), with 14px icons. The badge and title field are 24px high. | Must |
| CMP-5 | A card has a 4px edge in its colour on the left and thin lines on the other sides. The visualisation has a 1px border. There is 4px between cards. In greyscale every card has the same grey border, as now. | Must |
| CMP-6 | At 1366px, the first card starts at 80px or less, and a card with a one-line query is at most 70px high. | Must |
| CMP-7 | The marker of the current item or scope, the reference chips and the focus outlines are fully visible, and line up with what they mark. | Must |
| CMP-8 | The input of an empty item, the query box and a scope edit keep their size. The height of an iframe while it loads (96px now) becomes that of a clear item, so what is below a new item stays in place. | Must |

### Part 2: rows view

| ID | Requirement | Priority |
|---|---|---|
| ROW-1 | The View switch has the options Cards and Rows. Rows takes the place of Minimal; VIEW-2 to VIEW-5 apply to it. | Must |
| ROW-2 | At 700px and wider, each item is one row: number, title, query. The columns line up over all rows; the title column is 20% of the row, from 180 to 300px. | Must |
| ROW-3 | Number, title and the first line of the query are aligned. A long query wraps in its own column, and the row grows with it. | Must |
| ROW-4 | A title that doesn't fit ends in "…". Its full text is in a tooltip, and in the field when it has the focus. | Should |
| ROW-5 | The query box, warnings, scope edits and the input of an empty item open in the query column. | Must |
| ROW-6 | Below 700px, the title is above the query, as in a card without buttons. Nothing scrolls sideways at 375px. | Must |
| ROW-7 | At 1366px, a row with a one-line query is at most 45px high. | Must |
| ROW-8 | What the minimal view does otherwise stays: no buttons that change the list, collapsed items expand, a pending Undo ends, an open scope edit is settled first (VIEW-3, VIEW-6 to VIEW-15). | Must |
| ROW-9 | The link doesn't change: `view=minimal` opens rows, anything else opens cards (VIEW-18 to VIEW-22). The frozen links in `unit/cases/links.json` stay as they are. | Must |
| ROW-10 | Screen readers hear "Rows view: buttons that change the list are hidden", or "Cards view". | Must |

## Steps

Each step is its own feature branch, and leaves the site working.

1. **Header as a toolbar** (CMP-1 to CMP-3). `site/workspace/style.css` and a little of `site/workspace/index.html`. Low risk.
2. **Compact cards** (CMP-4 to CMP-8). `site/workspace/style.css` for the card, `site/iframe.css` for the item. The marker needs most care: `.item-is-current` in `iframe.css` has fixed distances to the body's 6px padding, and `item-keyboard.js` and `item-references.js` place the scope marker and the chips by measuring.
3. **Rows view** (ROW-1 to ROW-10). A grid on `.card` under `:root[data-view="minimal"]` in `style.css`; the labels in `index.html`; the announcement, and the tooltip of ROW-4, in `workspace.js`. `view-mode.js` and `infra/url-state.js` change in their comments only.

Step 3 can be built without step 2, but its rows are then higher than ROW-7 allows.

## Tests

- **New:** CMP-1, CMP-4 and CMP-6 in `workspace-ux.spec.ts`. Rename `workspace-minimal-view.spec.ts` to `workspace-rows-view.spec.ts`, and add columns that line up, a long query, a long title, warnings in the query column, and 699px and 700px wide.
- **Change the switch's names** (Full, Minimal) in `workspace-minimal-view`, `workspace-header-section`, `workspace-import-export` and `workspace-layout`.
- **Check, because they measure sizes:** `workspace-loading.spec.ts` (an item more than 90px high while loading), `workspace-ux.spec.ts` (a new item keeps its height; buttons next to the title from 800px), `workspace-references.spec.ts` (buttons, chips) and `workspace-keyboard.spec.ts` (markers).
- **Screenshots:** every full and minimal baseline in `workspace-layout.spec.ts` changes, and the one with the header section open. They are made on macOS (`-darwin`), so they must be refreshed and looked at on a Mac, after each step. The EDITOR's baselines must not change.
- **By hand:** light, dark and greyscale, and zoomed to 200%.
- `links-compatibility.spec.ts` and `unit/links.test.js` must pass unchanged.

## Documents to update when built

`FEATURES.md`, `CLAUDE.md`, `site/workspace/README.md`, `WORKSPACE-MINIMAL-VIEW.md` (replaced by the rows view), and in `WORKSPACE-UX.md` STYLE-2 to STYLE-4 and STYLE-9. STYLE-2 (a 5px border) and STYLE-4 (at most 1240px wide) already differ from the site.

## Risks

- **Smaller buttons and text** are harder to hit and read for some users. 24px is the minimum, not a comfortable size. If users complain, a density choice can come back.
- **Rows without buttons:** to add or move a query, the user has to switch to cards. That fits reading and refining a strategy, less so building one.
- **Narrower query column:** a long query wraps sooner. In the mock-up, 30 phrases took 7 lines instead of 5, but the row was still not much higher than the compact card (170 and 152px).

## Open questions

1. **Buttons in rows.** None, as the minimal view has now (proposed)? Or a few that show on hover and keyboard focus, or a "⋯" menu? Both can be added later. The menu goes against ITEM-18, and hover doesn't work on touch screens.
2. **One density or two.** Do compact cards replace the current cards (proposed), or do users get a Comfortable · Compact choice as well?
3. **Names.** Cards · Rows (proposed), or keep Full and Minimal?
