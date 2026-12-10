# Architecture plan: a cleaner structure for the JavaScript

Status: **the layers are built** (December 2026). This document describes the structure, what is still open, and why the scripts are not ES modules. The steps that led here are in the git history of this file.

The code of the EDITOR and the WORKSPACE (`site/scripts/`, outside `third-party/`) has a layered structure, guided by the SOLID principles. The site stays static: no bundler, no framework, no new runtime dependencies.

## Where it stands

- **The layers are there.** `core/` (no DOM), `ui/`, `infra/` and `hosts/`, with one global per file. `editor/editor.js` is about 230 lines and keeps the start-up, `syntaxCheck` and the buttons.
- **A query is parsed, checked and rendered separately**, through a syntax tree. Each check is a rule in a list.
- **One definition of the messages** between the two pages (`infra/protocol.js`), and one interface for where the EDITOR runs (`hosts/`) instead of `if (ws)` branches.
- **Unit tests in Node** for the parts without DOM: `core/`, the hosts, the protocol, both link states and the WORKSPACE's list.
- **Still large:** `workspace/workspace.js` (about 960 lines, the view) and `editor/item-keyboard.js` (about 510).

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
    url-state.js     the WORKSPACE's link
    clipboard.js     copying, for the EDITOR's copy buttons
  hosts/
    standalone-host.js   the EDITOR opened directly
    workspace-host.js    the EDITOR as an item (postMessage)
  editor/
    link-state.js    the EDITOR's link
    editor.js        start-up, syntaxCheck and the buttons
    item*.js         only for items of the WORKSPACE
    ...              small parts of the page: menu, colour mode, help image, unfinished edit
  workspace/
    item-list.js     the list as data: order, references, Undo
    workspace.js     the view: elements, iframes, buttons, keys and messages
    ...              small parts of the page: colour mode, view, notices, unfinished edit
  references.js      no DOM, used by both pages
  databases.js       no DOM, used by both pages
```

`third-party/` stays as it is: jQuery and the other vendored libraries keep their classic `<script>` tags, and our scripts use their globals.

### How the principles apply

- **S — Single Responsibility:** parsing, checking, rendering, persistence and messaging each live in their own module. `editor.js` wires them together.
- **O — Open/Closed:** every warning is a rule object in a list. A new check means a new file in `core/rules/`, not another branch in `syntaxCheck`. The database findings (`databases.js`) use the same rule interface.
- **L — Liskov Substitution:** `standalone-host.js` and `workspace-host.js` implement the same interface (`saveLink`, `reportEditMode`, `askBeforeScopeEdit`, ...), and the EDITOR works with either. This replaces the `if (ws)` branches.
- **I — Interface Segregation:** all messages between the WORKSPACE and its items are defined in `protocol.js`. Not fully reached: some direct calls that need an answer at once remain (see [Open points](#open-points)).
- **D — Dependency Inversion:** the core depends on nothing. The hosts, the link state and the scope editor get what they need passed in (`MedsyntaxLinkState.create(window, editorHost)`), so the EDITOR never calls `window.parent.postMessage` or `history.pushState` itself. This also makes the parts without DOM testable without Playwright.

## Open points

None of these is planned yet. Each would be its own small feature branch; the Playwright suite must pass after it, and existing links must keep loading.

- **Direct calls between the WORKSPACE and its items.** The WORKSPACE uses an item's `settleScopeEdit`, `resumeScopeEdit`, `cancelPendingScopeEdit`, `renumberItemReferences`, `itemQueryString`, `itemIsReady` and `#dynamic-input`; an item calls `otherScopeEditIsOpen` and `askBeforeScopeEdit` (through its host). They need an answer at once, which a message can't give:
  - the WORKSPACE reads an item's newest query string before its message arrives (Undo, the link);
  - it renumbers inside `changeItems`, so no message carries old numbers;
  - its click guard must decide at once whether an item has a scope edit open, and an item asks the same before it starts one.

  Making these asynchronous risks races (fast Undo, WebKit). Options: one small, documented item interface for these calls (the safest), or items that push their state to the WORKSPACE.
- **`editor/item-keyboard.js`** holds the keyboard tree, its marker and the scope edits of an item: three parts that could be separate files.
- **`workspace/workspace.js`** is still the whole view, with `items` as a global array. It can be split into files with one global each, as `editor.js` was; that needs no ES modules.
- **`hasUnbalancedSyntax`** in `references.js` copies the structure rules of `core/rules/`, because the WORKSPACE does not load them.
- **`stringLatestString`** is a global of `editor.js` that `item-references.js` sets.
- **The inline `on…` handlers** of the EDITOR need global functions. Replacing them adds little without ES modules.

## Classic scripts or ES modules

Decision (December 2026): **both pages keep classic scripts**, with one global per file where possible.

### The EDITOR: opening from `file://`

Browsers refuse module scripts from `file://` pages (origin `null`), so with modules the EDITOR would no longer open by double-clicking `site/index.html`. That must keep working. It did in Chromium, Firefox and WebKit (query, visualisation, link) when this was decided; not checked again since `editor.js` was split further, which added only classic scripts. Modules would mostly change how the files are loaded; the layers are there without them.

### The WORKSPACE: no `file://` to lose, but shared scripts

The WORKSPACE does not work from `file://` in any browser, with or without modules: origin `null` blocks its messages and its calls into items, and Chromium blocks the icons. So for this page the choice is only between modules and classic scripts.

Pros of ES modules:

- **Explicit dependencies.** Each file says what it imports; the order of the `<script>` tags no longer matters.
- **No accidental globals.** `items`, `editMode` and the rest become private to their file, which helps when splitting `workspace.js`.
- **Better tooling.** Editors can follow imports and find unused code, and Node can import the files in unit tests without `vm`.
- **No loss of use.** The page needs a server anyway; `npm start` and GitHub Pages both work with modules.

Cons of ES modules:

- **Two systems side by side.** `infra/protocol.js`, `references.js` and `databases.js` are loaded by both pages, so they must stay classic for the EDITOR. The WORKSPACE's modules would still read those globals.
- **Items need globals.** They call `otherScopeEditIsOpen` and `askBeforeScopeEdit` on the WORKSPACE's window, so these must be put on `window` by hand.
- **Different timing.** Modules run after the page is parsed. `workspace/color-mode.js` and `workspace/view-mode.js` must stay classic scripts in the head, or the page can flash in the wrong look.
- **All or nothing.** If one imported file fails to load, none of the modules that depend on it run.
- **Work without visible gain**, with a full test run in all browsers.

Classic scripts keep one way of working for both pages, shared files that need nothing special, and no migration risk. The price: load order and unique global names stay our own responsibility.

### When to reconsider

If the EDITOR no longer has to open from disk, both pages and the shared files can switch together. Then:

- use relative imports with the extension (`import {parse} from './core/parser.js'`), so the pages keep working under a sub-path, and no bare names;
- keep the `.js` extension rather than `.mjs`: any static host works, as long as it serves `.js` as `text/javascript`;
- replace the EDITOR's inline `on…` handlers with `addEventListener`, because they can't reach module functions;
- update the script-order rules in `CLAUDE.md`.

## What to avoid

Classes everywhere, a framework, or dependency-injection plumbing. Small modules with plain functions, plus one interface for hosts and one for rules, give most of the benefit.
