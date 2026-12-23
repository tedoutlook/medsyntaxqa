# MedSyntaxMulti

Workspace for Medsyntax: a list of queries, each in its own Medsyntax editor.

Page: https://tedgrm.github.io/medsyntaxexperimental/workspace
Version: 0.2
##

## How MedSyntaxMulti relates to Medsyntax

MedSyntaxMulti (the WORKSPACE, `site/workspace/index.html`) is not a separate editor. It is a list around the Medsyntax editor (the EDITOR, `site/index.html`): every item in the list is the EDITOR itself, loaded in an iframe. Parsing, the syntax view, warnings and the scope editor all come from the EDITOR, so a change there changes every item too.

| | Medsyntax (EDITOR) | MedSyntaxMulti (WORKSPACE) |
|---|---|---|
| Page | `site/index.html` | `site/workspace/index.html` |
| Version | 1.0 | 0.2, experimental |
| Holds | one query | a list of queries (items) |
| Scripts | `site/scripts/editor/` | `site/scripts/workspace/` |
| Styles | `site/style.css` (+ `site/iframe.css` as an item) | `site/workspace/style.css` |
| Shared | `site/scripts/references.js`, `site/scripts/databases.js`, `site/scripts/third-party/` | the same files |

### Items are EDITORs in iframes

The WORKSPACE builds each item as an iframe with `src="../index.html?ws=<id>#<its EDITOR query string>"` (after the `#`, so the server never gets it, whatever its length), sized to its content by iframe-resizer. The `ws` parameter tells the EDITOR it is an item. It then:

- adds the class `ws-embedded` to `<html>` and loads `site/iframe.css`, the look of an item (with dark mode);
- hides its own title field and clear, demo and copy buttons: the card header of the WORKSPACE has these instead;
- runs the item-only modules (`item.js`, `item-keyboard.js`, `item-references.js`, `item-database.js`), which do nothing without `ws`.

Opened without `ws`, the EDITOR is the stand-alone app and does not change because of the WORKSPACE.

An item's id stays the same while the page is open. Its position in the list gives its number (`#1`), its colour and its place in the link. Adding, removing or moving an item never reloads the other items.

### Messages between the pages

The pages talk with `window.postMessage`, and the WORKSPACE only accepts messages from its own origin, so both must come from the same server.

- An item tells the WORKSPACE when its query or title changed (`updateUrl`), when a scope edit opens or closes (`setEditMode`), when it changed size, and about keyboard moves between items.
- The WORKSPACE sends each item its state (colour, number, theme and the chosen database), the references to other items, the title from the card header, and the commands of the card buttons (edit, clear).

`CLAUDE.md` lists every message type and payload. If one changes, change both pages together.

### What only the WORKSPACE has

- A list of items: add, remove (with Undo), move, duplicate, collapse, titles.
- References between items: `#1` in a query stands for item 1, and the numbers follow when items move.
- A database choice for the whole list, with syntax checks per database in every item (`db=<id>` in the link).
- Two views: cards, and rows with one query per row (`view=minimal` in the link).
- Keyboard navigation across items, and one scope edit open at a time.

### Links

Both pages keep their state in the link, compressed with LZString. The EDITOR's link holds one query and title. The WORKSPACE's link holds its state after the `#`: `items` (every item's EDITOR query string, in order, as one JSON array compressed once), plus `db` and `view` for the whole list (`site/scripts/infra/url-state.js`). Older links, with each item as `<position, 9 digits>iframequery=…` and `db` and `view` in the query string, keep opening and are rewritten in the new format. Items don't get `db` or `view` in their own links.

### Serving

Serve the site from `site/` (`npm start`), not from `site/workspace/` on its own: the WORKSPACE loads the EDITOR (`../index.html`) and the shared scripts (`../scripts/`) from the folder above it. Use relative paths only, so both pages also work on GitHub Pages under a sub-path.

### Tests

EDITOR tests start with `editor-` and WORKSPACE tests with `workspace-` in `playwright/`. `editor-embedded.spec.ts` tests the EDITOR as an item (`?ws=<n>` and its messages to the parent).

## Attributions
jQuery is under MIT License from https://github.com/jquery/jquery Copyright OpenJS Foundation and other contributors

LZString is under MIT License from https://github.com/pieroxy/lz-string Copyright (c) 2013 pieroxy

iframe-resizer is under GPLv3 License from https://github.com/davidjbradshaw/iframe-resizer Copyright (c) 2013 David J. Bradshaw

Lucide icons are under ISC License from https://github.com/lucide-icons/lucide Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
##
