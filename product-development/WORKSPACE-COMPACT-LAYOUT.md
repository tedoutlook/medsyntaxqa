# WORKSPACE compact cards and rows view: requirements

Status: **built** (2026-12-23), except the new macOS screenshots of `workspace-layout.spec.ts`. See [As built](#as-built). It adds to [WORKSPACE-UX.md](WORKSPACE-UX.md) and changes [WORKSPACE-MINIMAL-VIEW.md](WORKSPACE-MINIMAL-VIEW.md): the rows view takes the place of the minimal view.

## Goal

The WORKSPACE should show as many queries as an office or scientific application would. Now a one-line query of about 27px takes a card of 107px, and the first card starts at 220px.

- **Part 1, compact cards:** the full view with a header like a toolbar and cards with little padding. Every button stays.
- **Part 2, rows view:** one row per query: on the left its number and title with the buttons under them, on the right the query. It replaces the minimal view.

Measured with 14px text, by adding CSS to the real pages in Chromium (a mock-up, not the final design):

| | Now | Compact cards | Rows |
|---|---|---|---|
| Top of the first card, 1366px wide | 220px | 67px | 67px |
| Card with a one-line query | 107px | 65px | 58px |
| Card with nested brackets (two levels) | 135px | 93px | 68px |
| Card with only a title | 144px | 107px | 82px |
| Card with a query of 30 phrases | 239px | 152px | 171px |
| Card with an unbalanced bracket (query box, warning, visualisation) | 240px | 198px | 173px |
| Top of the first card, 375px wide | 292px | 185px | 185px |

Only one-line queries pay for the buttons in rows (40px without them); higher rows have room under the title anyway.

With 12 mostly one-line queries at 1366x768, 4 cards are fully visible now. In an earlier mock-up with 13px text and a two-row header it was 9 with compact cards.

## Decisions

The first two were decided on 2026-12-23; the others were proposals, and were built as proposed.

- In rows, **all card buttons are under the title**, always visible. So the user can add, move and copy queries without changing the view, also on a touch screen. The WORKSPACE then has no view without buttons any more: the two views differ in arrangement only.
- In rows, **a long title never makes its field wider: it wraps, and the field gets higher** (decided 2026-12-23). In cards the title stays on one line, as now.
- Both views stay, for now. Rows can do all that cards can, in less space except for long queries, so cards may go later.
- Compact cards **replace** the look of the full view. There is no third choice for density.
- The text goes from 15px to **14px**, not 13px.
- The switch reads **Cards · Rows** instead of Full · Minimal.
- The link keeps **`view=minimal`** for the rows view. A new value would add a link format to support forever, and an older version would open it as full. Every existing minimal link opens in rows, now with the buttons.
- Both parts are mostly CSS. The elements and their order in the page stay the same, so the Tab order does too, and changing the view still moves and reloads no iframe.
- Items look the same in both views and don't know the view (VIEW-23 stays).
- An EDITOR opened directly doesn't change: item styles stay under `.ws-embedded` in `site/iframe.css` (COMP-2).

## Requirements

### Part 1: compact cards

| ID | Requirement | Priority |
|---|---|---|
| CMP-1 | At 1366px and wider, the wordmark, its line, View, Database and the toggle of the header section are on one row. The buttons above the list are on the next. Narrower, they wrap. | Must |
| CMP-2 | The collapsed header section is as wide as its toggle. Open, its contents take the full width below the first row, and the toggle stays in its place. What is in it, and its remembered state, don't change. | Must |
| CMP-3 | The text next to Database ("No syntax checks for a database") no longer takes space, but still describes the dropdown for screen readers (`aria-describedby`) and is its tooltip. | Should |
| CMP-4 | Card buttons are 24 by 24px (the minimum of WCAG 2.2 AA, 2.5.8), with 14px icons. The badge and title field are 24px high. | Must |
| CMP-5 | A card has a 4px edge in its colour on the left and thin lines on the other sides. The visualisation has a 1px border. There is 4px between cards. In greyscale every card has the same grey border, as now. | Must |
| CMP-6 | At 1366px, the first card starts at 80px or less, and a card with a one-line query is at most 70px high. | Must |
| CMP-7 | The marker of the current item or scope, the reference chips and the focus outlines are fully visible, and line up with what they mark. | Must |
| CMP-8 | The input of an empty item and a scope edit keep their size. The query box is as wide as the item and as high as its text. The height of an iframe while it loads (96px now) becomes that of a clear item, so what is below a new item stays in place. | Must |

### Part 2: rows view

| ID | Requirement | Priority |
|---|---|---|
| ROW-1 | The View switch has the options Cards and Rows. Rows takes the place of Minimal; VIEW-2 to VIEW-5 apply to it. | Must |
| ROW-2 | At 800px and wider, each item is one row: on the left number and title, on the right the query. The columns line up over all rows; the left column is 20% of the row, from 284 to 300px. | Must |
| ROW-11 | All card buttons are on one line under the number and title, also the ten of an item with references (Copy full query), in the same order and groups as in cards. They stay 24 by 24px (CMP-4), with 2px between them. Tooltips are below the buttons, where they don't cover the title (in cards above them), and are not cut off at the left edge of the page. | Must |
| ROW-3 | Number, title and the first line of the query are aligned. A long query wraps in its own column, and the row grows with it. | Must |
| ROW-4 | The title field is as wide as the left column leaves it, whatever its text, the same in every row. A long title wraps, also inside a word that doesn't fit, and is always fully visible: the field grows with it while the user types, and after a change of view or window width. The buttons move down with it. | Must |
| ROW-13 | A title stays one line of text. Enter adds no line break, and line breaks in pasted text become spaces. Links, export and import don't change. | Must |
| ROW-14 | The placeholder of a collapsed item without a title (the start of its query) stays on one line. | Should |
| ROW-5 | The query box, warnings, scope edits and the input of an empty item open in the query column. | Must |
| ROW-6 | Below 800px, the title and the buttons are above the query. The title is as wide as the card there, and a long one wraps too. Nothing scrolls sideways at 375px. | Must |
| ROW-7 | At 1366px, a row with a one-line query and a one-line title is at most 62px high. Each extra line of the title adds about 20px, unless the query is higher. | Must |
| ROW-8 | Everything on the page works as in cards: Add query at the top, the example buttons, Undo, collapsing. Changing the view keeps collapsed items collapsed and a pending Undo available. This drops VIEW-6 to VIEW-8 and VIEW-11 to VIEW-15 of the minimal view; the Tab order is that of KEY-1. An open scope edit is still settled first (VIEW-3). | Must |
| ROW-12 | A collapsed row shows number, title and the buttons that a collapsed item has (ITEM-8 in [WORKSPACE-UX.md](WORKSPACE-UX.md)), and no query. At 800px and wider the buttons are then next to the title, from where the queries start, so the row is one line high; the title keeps its width and wraps as in other rows. | Must |
| ROW-9 | The link doesn't change: `view=minimal` opens rows, anything else opens cards (VIEW-18 to VIEW-22). The frozen links in `unit/cases/links.json` stay as they are. | Must |
| ROW-10 | Screen readers hear "Rows view" or "Cards view". | Must |

## Steps

Each step is its own feature branch, and leaves the site working.

1. **Header as a toolbar** (CMP-1 to CMP-3). `site/workspace/style.css` and a little of `site/workspace/index.html`. Low risk.
2. **Compact cards** (CMP-4 to CMP-8). `site/workspace/style.css` for the card, `site/iframe.css` for the item. The marker needs most care: `.item-is-current` in `iframe.css` has fixed distances to the body's 6px padding, and `item-keyboard.js` and `item-references.js` place the scope marker and the chips by measuring.
3. **Rows view** (ROW-1 to ROW-14). A grid on `.card` under `:root[data-view="minimal"]` in `style.css`; the rule there that hides the buttons goes. The labels in `index.html`. In `workspace.js`, `setView` no longer expands items or ends Undo; its announcement changes. The title field becomes a `<textarea>` in both views, because an `<input>` can't wrap (`createItem`, `setUpTitle`, `PartElements`). CSS `field-sizing: content` with a fixed width gives its height; a browser without it needs the height set by a script, on typing, renaming, and a change of view or width. `view-mode.js` and `infra/url-state.js` change in their comments only.

Step 3 needs step 2: ten buttons of 32px, as they are now, do not fit on one line in the left column.

## Tests

- **New:** CMP-1, CMP-4 and CMP-6 in `workspace-ux.spec.ts`. Rename `workspace-minimal-view.spec.ts` to `workspace-rows-view.spec.ts`, and add columns that line up, a long query, a long title (same width, higher field, nothing cut off, in every browser), Enter and a pasted line break in a title, warnings in the query column, all ten buttons on one line under the title, and 799px and 800px wide. Replace its tests of hidden buttons, expanding and Undo by tests that the buttons work in rows and that collapsed items and Undo stay (ROW-8).
- **Change the switch's names** (Full, Minimal) in `workspace-minimal-view`, `workspace-header-section`, `workspace-import-export` and `workspace-layout`.
- **Check, because they measure sizes:** `workspace-loading.spec.ts` (an item more than 90px high while loading), `workspace-ux.spec.ts` (a new item keeps its height; buttons next to the title from 800px), `workspace-references.spec.ts` (buttons, chips) and `workspace-keyboard.spec.ts` (markers).
- **Screenshots:** every full and minimal baseline in `workspace-layout.spec.ts` changes, and the one with the header section open. They are made on macOS (`-darwin`), so they must be refreshed and looked at on a Mac, after each step. The EDITOR's baselines must not change.
- **By hand:** light, dark and greyscale, and zoomed to 200%.
- `links-compatibility.spec.ts` and `unit/links.test.js` must pass unchanged.

## As built

- **Step 1.** `site/workspace/style.css`: the header is one wrapping flex row, and `.header-section` is `display: contents`, so its toggle is part of that row and its contents are a full-width box below it. The toggle is no longer bold when open: it would get wider and could wrap. The text of the chosen database is visually hidden, and is also the dropdown's `title` (`showDatabaseSub` in `workspace.js`). The buttons above the list are 28px high. The first card starts at 76px at 1366px wide (CMP-6). Tests: `workspace-header-section.spec.ts` and `workspace-database.spec.ts`. The centering tests in `workspace-keyboard.spec.ts` now use a window 500px high: with the short header and compact cards, card 4 can't be scrolled to the middle of a high one.
- **Step 2.** `site/workspace/style.css` and `site/iframe.css`. At 1366px a card with a one-line query is 66px high. The body of an item has a padding of 3px above and below and 5px beside it: the marker of the current item is drawn in it, and it leaves room for the focus outline of the query box. There is 1px between an item and its card's bottom line, because an item's height can be a fraction and would cover that line. A clear item and its iframe are 78px high, also while it loads. Tests: `workspace-ux.spec.ts` ("cards are compact") and `workspace-loading.spec.ts`.
- **Step 3.** The grid and the title are in `site/workspace/style.css`, under `:root[data-view="minimal"]`. At 1366px a row with a one-line query and title is 61px high. The title is a `<textarea>` in both views (`createItem`). `keepOneLine` in `workspace.js` turns pasted line breaks into spaces, Enter does nothing, and Tab to it selects its text, as in the `<input>` it was. `fitTitle` sets its height in a browser without `field-sizing`; its tests run in every browser, with and without `field-sizing`. Tests: `workspace-rows-view.spec.ts`.
- **Query box.** Changed after step 3: it was at most 760px wide and at least 84px high. `site/iframe.css` makes it as wide as the item and as high as its text, only in items; `fitQueryBox` in `site/scripts/editor/item.js` sets the height in a browser without `field-sizing`. Tests: `workspace-ux.spec.ts`.
- **Card border.** Changed after step 3: in light and dark mode the left border keeps the full item colour over its whole height; it used to fade downwards. The bottom border now fades to the right, as the top border does. Test: `expectCardGradient` in `workspace-ux.spec.ts`.
- **Collapsed rows (ROW-12).** Changed after step 3: the buttons were under the title there too, so collapsing a row saved nothing. Test: `workspace-rows-view.spec.ts`.

## Risks

- **Smaller buttons and text** are harder to hit and read for some users. 24px is the minimum, not a comfortable size. If users complain, a density choice can come back.
- **No quiet view:** someone who used the minimal view to hide the buttons, or shared such a link, now sees them.
- **Tight buttons:** 2px between them, with Remove next to Add. Remove still asks first, and has Undo (ITEM-2).
- **The title in cards:** a `<textarea>` can't show "…" at the end of a title that is wider than the card, as the `<input>` does now. It is cut off there; in rows it always shows in full.
- **Narrower query column:** a long query wraps sooner. In the mock-up, 30 phrases took 7 lines instead of 5, but the row was still not much higher than the compact card (171 and 152px).

## Open questions

- Are cards still needed next to rows? Rows are lower, except for long queries.
- Is the text or are the buttons too small for some users? Then a Comfortable · Compact choice is an option.
