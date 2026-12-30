# Medsyntax

A syntax assistant for (medical) search-engine queries, with a scope-driven editor.

Page: https://www.medsyntax.org
Version: 1.0

## Usage

Medsyntax has two pages:

- **Medsyntax** (`site/index.html`): the editor for one query. Paste or type a search query (PubMed, Embase and similar). Medsyntax shows its structure (brackets, operators, fields), warns about syntax problems, and lets you change one part of the query at a time:
  - Hover over the query to pick a scope (a term, a bracketed group, an operator).
  - Click to edit that scope, press Enter to accept the edit, or click outside it to cancel.
  - Copy the query with the copy buttons, or share it: the link in the address bar holds the query and its title.
- **MedSyntaxMulti** (`site/workspace/`, version 0.2, experimental): a workspace with a list of queries, each in its own Medsyntax editor. You can add, remove, reorder and title items, refer from one item to another (`#1`), choose a database for its syntax checks, switch between cards and rows, and move around with the keyboard. The link in the address bar holds the whole list.

Links hold their state in the URL (compressed with LZString), so nothing is stored on a server. Bookmark or share a link to keep your work.

## Development

The site is plain HTML, CSS and JavaScript (ES modules, with jQuery), with no build step and no framework: `site/` is served as it is. Everything that is published comes from `site/` (see [Deployment](#deployment) for the versioned copy).

### Requirements

- [Node.js](https://nodejs.org/) 22.12 or later (for the dev server and the tests)

### Setup

```bash
npm install
npx playwright install
```

The second command downloads the browsers the tests use (Chromium, Firefox and WebKit).

### Run the site locally

```bash
npm start
```

This serves `site/` at http://127.0.0.1:8080/ (set `PORT` to use another port):

- Editor: http://127.0.0.1:8080/index.html
- Workspace: http://127.0.0.1:8080/workspace/

Serve the site from `site/`, not from `site/workspace/` on its own: the workspace loads the editor and scripts from the folder above it, and both pages must come from the same server. Opening `site/index.html` straight from disk does not work: browsers refuse ES modules from `file://`.

### Tests

The end-to-end tests are in `playwright/` and use [Playwright](https://playwright.dev/). They start the dev server on their own.

| Command | What it does |
|---|---|
| `npm run pw-test` | Run all tests in Chromium, Firefox and WebKit |
| `npm run pw-test -- --project=chromium` | Run the tests in one browser |
| `npm run pw-test -- playwright/editor.spec.ts` | Run one test file |
| `npm run pw-test-gui` | Open Playwright's UI mode |
| `npm run pw-codegen` | Record a new test |
| `npx playwright show-report` | Open the report of the last run |

The layout tests compare screenshots with baselines. After an intended layout change, refresh them with `npx playwright test editor-layout --update-snapshots` (or `workspace-layout`), check the new images, and commit them.

### Project layout

- `site/`: the published site (the editor, the workspace, styles and scripts)
  - `site/scripts/editor/`: the editor's scripts
  - `site/scripts/workspace/`: the workspace's scripts
  - `site/scripts/third-party/`: unmodified copies of third-party libraries (see Attributions)
- `server.js`: a static dev server with no dependencies
- `playwright/`: the end-to-end tests
- `product-development/`: research, requirements, the feature list (`FEATURES.md`), the backlog (`BACKLOG.md`) and other product documents; not part of the site

See `site/workspace/README.md` for how the workspace relates to the editor (items, messages, links), and `CLAUDE.md` for the full detail.

### Deployment

Finished features are collected on the branch `develop`, which is not published. Pushes to `main` are deployed to GitHub Pages by `.github/workflows/static.yml`, which publishes only a copy of the `site/` folder. In that copy, made by `deploy/build.sh`, the scripts, stylesheets and item pages have the commit in their names, and those of the last 10 deploys stay available, so browsers don't mix files of two versions. In the repository's Pages settings, the source must be GitHub Actions.

## Licence

Medsyntax is licensed under the GNU General Public License v3.0. See `LICENSE`.

## Attributions

jQuery is under MIT License from https://github.com/jquery/jquery Copyright OpenJS Foundation and other contributors

LZString is under MIT License from https://github.com/pieroxy/lz-string Copyright (c) 2013 pieroxy

iframe-resizer is under GPLv3 License from https://github.com/davidjbradshaw/iframe-resizer Copyright (c) 2013 David J. Bradshaw

Lucide icons are under ISC License from https://github.com/lucide-icons/lucide Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

The database checks in `site/scripts/databases.js` are ported from the MedSyntax Framework (`Medsyntax-Framework` branch of mrgtverleg-lgtm/MedsyntaxQA, GPLv3).
