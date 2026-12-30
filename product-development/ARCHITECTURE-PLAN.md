# Architecture plan: a cleaner structure for the JavaScript

Status: **the layers are built** (December 2026). This document describes the structure, what is still open, and how the scripts are loaded as ES modules. The steps that led here are in the git history of this file.

The code of the EDITOR and the WORKSPACE (`site/scripts/`, outside `third-party/`) has a layered structure, guided by the SOLID principles. The site stays static: no bundler, no framework, no new runtime dependencies.

## Where it stands

- **The layers are there.** `core/` (no DOM), `ui/`, `infra/` and `hosts/`. `editor/editor.js` is about 380 lines and keeps the start-up, `syntaxCheck` and the buttons.
- **Both pages use ES modules**, with one entry module each (`main.js`).
- **A query is parsed, checked and rendered separately**, through a syntax tree. Each check is a rule in a list.
- **One definition of the messages** between the two pages (`infra/protocol.js`), one of their direct calls (`infra/direct-calls.js`), and one interface for where the EDITOR runs (`hosts/`) instead of `if (ws)` branches.
- **Unit tests in Node** for the parts without DOM: `core/`, the hosts, the protocol, both link states and the WORKSPACE's list.
- **Still large:** `workspace/workspace.js` (about 1450 lines, the view) and `editor/item-keyboard.js` (about 650).

## Structure

SOLID comes from class-based OO. In plain JS it works best as a pure core with a thin layer that touches the DOM: small modules with plain functions, not classes everywhere.

```
site/scripts/
  core/          no DOM, pure functions; unit-tested in Node
    clean-query.js   text → cleaned-up text
    tokenizer.js     text → tokens
    parser.js        tokens → syntax tree (terms, operators, groups, fields)
    rules/           one file per check: brackets.js, double-operator.js, quotes.js, ...
    rules/index.js   the rule list: [{id, kind, check(query) → findings}]
  ui/
    render-tree.js   syntax tree → DOM nodes
    scope-editor.js  picking a scope, editing it, confirm / cancel
    warnings-view.js findings → warning elements
  infra/
    protocol.js      message types and payload builders/parsers, shared by both pages
    direct-calls.js  the calls between both pages that need an answer at once
    url-state.js     the WORKSPACE's link
    clipboard.js     copying, for the EDITOR's copy buttons
    timing-marks.js  how long the user's waits take, for the timing tests
    offline.js       registers the service worker
    usage.js         counts visits and a few actions in our own Matomo
  hosts/
    standalone-host.js   the EDITOR opened directly
    workspace-host.js    the EDITOR as an item (postMessage)
  editor/
    main.js          the entry module: starts everything, in order
    link-state.js    the EDITOR's link
    editor.js        start-up, syntaxCheck and the buttons
    item*.js         only for items of the WORKSPACE
    ...              small parts of the page: menu, colour mode, help image, unfinished edit
  workspace/
    main.js          the entry module: starts everything, the items last
    item-list.js     the list as data: order, references, Undo
    load-queue.js    which items load now, and which wait
    workspace.js     the view: elements, iframes, buttons, keys and messages
    ...              small parts of the page: colour mode, view, notices, unfinished edit
  privacy/
    main.js          the privacy page: the opt-out of the counting
  references.js      no DOM, used by both pages
  databases.js       no DOM, used by both pages
```

Next to `scripts/`, `site/sw.js` is the service worker: it keeps the site working without a connection ([OFFLINE-CACHING.md](OFFLINE-CACHING.md)).

`third-party/` stays as it is: jQuery and the other vendored libraries keep their classic `<script>` tags, and our scripts use their globals.

### How the principles apply

- **S — Single Responsibility:** parsing, checking, rendering, persistence and messaging each live in their own module. `editor.js` wires them together.
- **O — Open/Closed:** every warning is a rule object in a list. A new check means a new file in `core/rules/`, not another branch in `syntaxCheck`. The database findings (`databases.js`) use the same rule interface.
- **L — Liskov Substitution:** `standalone-host.js` and `workspace-host.js` implement the same interface (`saveLink`, `reportEditMode`, `askBeforeScopeEdit`, ...), and the EDITOR works with either. This replaces the `if (ws)` branches.
- **I — Interface Segregation:** all messages between the WORKSPACE and its items are defined in `protocol.js`, and the few calls that need an answer at once in `direct-calls.js` (see [Direct calls](#direct-calls)).
- **D — Dependency Inversion:** the core depends on nothing. The hosts, the link state and the scope editor get what they need passed in (`MedsyntaxLinkState.create(window, editorHost)`), so the EDITOR never calls `window.parent.postMessage` or `history.pushState` itself. This also makes the parts without DOM testable without Playwright.

### Direct calls

Some calls between the WORKSPACE and its items can't be messages, because they need an answer at once:

- the WORKSPACE reads an item's newest query string before its message arrives (Undo, the link);
- it renumbers inside `changeItems`, so no message carries old numbers;
- its click guard must decide at once whether an item has a scope edit open, and an item asks the same before it starts one.

Decision (December 2026): they stay direct, behind one small interface, `infra/direct-calls.js`. Each page offers one object with all its calls, or none. The other option, items that push their state to the WORKSPACE, would make them asynchronous and risks races (fast Undo, WebKit).

The WORKSPACE still reads a few things from an item's page itself: its height, its query box (to copy the query, to keep what was typed in an item whose scripts didn't load, and to see whether its page is there at all), and an item reads the WORKSPACE's theme before anything shows. Most of these must also work without the item's scripts.

## Open points

None of these is planned yet. Each would be its own small feature branch; the Playwright suite must pass after it, and existing links must keep loading.

- **`editor/item-keyboard.js`** holds the keyboard tree, its marker and the scope edits of an item: three parts that could be separate files.
- **`workspace/workspace.js`** is still the whole view. It can be split into modules, as `editor.js` was.
- **`hasUnbalancedSyntax`** in `references.js` copies the structure rules of `core/rules/`, because the WORKSPACE does not load them.
- **The objects around the exports** (`export const MedsyntaxParser = (() => …)()`) date from the classic scripts. Plain named exports (`import {parse} from './parser.js'`) can replace them, file by file.

## ES modules

Decision (December 2026): **both pages use ES modules.** Earlier that month they were dropped, to keep the EDITOR opening from `file://`; that requirement has been given up.

What it gives:

- **Explicit dependencies.** Each file says what it imports; there is no order of `<script>` tags to keep.
- **No accidental globals.** Only what the other page calls is on `window`.
- **All or nothing.** If one file doesn't load, none of the code runs. An item is then loaded again by the WORKSPACE, without a list of scripts to check.
- **Better tooling.** Editors can follow imports, and Node imports the files in unit tests without `vm`.

What it costs:

- **The EDITOR needs a server.** Browsers refuse module scripts from `file://` pages (origin `null`): the page opens, but nothing works. The WORKSPACE never worked from `file://`.
- **A list of modules per page.** On its own, the browser finds a module's imports only after it has loaded, level by level. Each page therefore has a `<link rel="modulepreload">` in its head for every module it uses, so they load at once. The lists must follow the imports. This was chosen over a bundler (December 2026), which would also give fewer files, but needs a build step.

### Deploys and cached files

GitHub Pages lets browsers cache each file on its own for some minutes, so just after a deploy a browser could combine new modules with old ones, and then none run. `deploy/` therefore publishes the scripts and stylesheets with the commit in their names. This was chosen over a bundler (December 2026): the source stays as it is, and file names with a hash would need the earlier files too.

The WORKSPACE and its items are separate pages, so the EDITOR is also published as `index-<commit>.html`, and a WORKSPACE loads its items from the one of its own version. The messages and direct calls between them therefore don't have to work with other versions.

The files of the last 10 deploys stay available, for cached pages and open tabs. In a tab older than that, an item that has to load (a new or moved one) can't: the WORKSPACE then asks to reload the page, which keeps the queries.

### Loading without races

- The browser runs an entry module after the page is parsed and all imports have loaded, and before the load event. `main.js` then starts everything in one go, so no event or message comes in between.
- An item has finished its start-up before its iframe's load event, on which the WORKSPACE sends its first messages. The WORKSPACE makes its items last, after everything they call on its window.
- No module imports a module that imports it back (`unit/import-cycles.test.js`). Until December 2026 the item modules imported each other in a circle, and so did `workspace.js` and `workspace/unfinished-edit.js`; now `main.js` passes what a lower module calls up into its `setUp…` function. The same goes for the `medsyntax:rendered` event, now `setUpEditor`'s `afterRender`, and the setter `setScopeEditGuard`, now its `scopeEditMayStart`; the only event of our own left is `medsyntax:theme`, sent by the WORKSPACE's classic colour script.
- What the user types before the modules are there stays, unless the link has a query (or title) itself: then that one wins.
- `workspace/color-mode.js` and `workspace/view-mode.js` stay classic scripts in the head, or the page could flash in the wrong look.

`playwright/script-loading.spec.ts` tests all of this with files that are held, delayed, reordered or failing.

## What to avoid

Classes everywhere, a framework, or dependency-injection plumbing. Small modules with plain functions, plus one interface for hosts and one for rules, give most of the benefit.
