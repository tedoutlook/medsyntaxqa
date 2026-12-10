# Architecture plan: a cleaner structure for the JavaScript

Status: **steps 1, 3, 4, 5 and 7 done, step 2 done for the protocol; step 6 dropped** (December 2026). What is left is under [Open points](#open-points).

A plan to give the code of the EDITOR and the WORKSPACE (`site/scripts/`, outside `third-party/`) a layered structure, guided by the SOLID principles. It planned ES modules too (step 6), which were dropped. The site stays static: no bundler, no framework, no new runtime dependencies.

## Where it stands

- **The layers are there.** `core/` (no DOM), `ui/`, `infra/` and `hosts/`, with one global per file. `editor/editor.js` is about 230 lines (it was about 1,035) and keeps the start-up, `syntaxCheck` and the buttons.
- **A query is parsed, checked and rendered separately**, through a syntax tree. Each check is a rule in a list.
- **One definition of the messages** between the two pages (`infra/protocol.js`), and one interface for where the EDITOR runs (`hosts/`) instead of `if (ws)` branches.
- **Unit tests in Node** for the parts without DOM: `core/`, the hosts, the protocol, both link states and the WORKSPACE's list.
- **Still large:** `workspace/workspace.js` (about 960 lines, the view) and `editor/item-keyboard.js` (about 510).

### Before step 1

- **Two large files.** `editor/editor.js` and `workspace/workspace.js` were about 1,035 lines each, and mixed parsing, DOM rendering, URL state, clipboard, messaging and UI state.
- **The parser produced HTML, not a structure**, with regexes, placeholders and fix-ups. A query couldn't be checked, tested or rendered without doing the other two.
- **Shared globals**, load order and inline `on…` handlers tied the scripts together, and the WORKSPACE called item functions directly.
- **The message protocol was spread out**, with no shared definition between the two pages.
- **Many `if (ws)` branches** in the EDITOR.
- **Already in good shape:** `databases.js` and `references.js`, without DOM. They were the model for the rest.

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

Different from the first plan: `references.js` and `databases.js` did not move to `core/`, and there are no separate `editor-app.js` and `workspace-app.js`; `editor.js` and `workspace.js` do the wiring.

`third-party/` stays as it is: jQuery and the other vendored libraries keep their classic `<script>` tags, and our scripts use their globals.

### How the principles apply

- **S — Single Responsibility:** parsing, checking, rendering, persistence and messaging each live in their own module. `editor.js` wires them together.
- **O — Open/Closed:** every warning is a rule object in a list. A new check means a new file in `core/rules/`, not another branch in `syntaxCheck`. The database findings (`databases.js`) use the same rule interface.
- **L — Liskov Substitution:** `standalone-host.js` and `workspace-host.js` implement the same interface (`saveLink`, `reportEditMode`, `askBeforeScopeEdit`, ...), and the EDITOR works with either. This replaces the `if (ws)` branches.
- **I — Interface Segregation:** all messages between the WORKSPACE and its items are defined in `protocol.js`. Not fully reached: some direct calls that need an answer at once remain (step 2).
- **D — Dependency Inversion:** the core depends on nothing. The hosts, the link state and the scope editor get what they need passed in (`MedsyntaxLinkState.create(window, editorHost)`), so the EDITOR never calls `window.parent.postMessage` or `history.pushState` itself. This also makes the parts without DOM testable without Playwright.

## Steps

Each step is its own small feature branch. The Playwright suite must pass after each one, and existing links must keep loading.

1. **Pull the parser out.** `core/tokenizer.js` and `core/parser.js` return a syntax tree; `ui/render-tree.js` renders the same DOM as today. Add fast unit tests for the tree with Node's built-in test runner (`node --test`, no new dependency).
   *Done.* Compared with the old regex parser on about 245,000 queries (the tests' strings, the Embase fixture and random ones): the same DOM, except where the old one wrote broken HTML (square brackets paired across a quote or a round bracket, or text after a field or bracket at the end of a quote that runs on outside it). Text is now rendered as text: HTML in a query no longer runs, and `___` and entities are shown unchanged.
2. **Add `infra/protocol.js`**, shared by both pages: the message types and payload formats. Replace the WORKSPACE's direct calls into items with messages.
   *Protocol done:* every message and payload is defined in `infra/protocol.js`, and all `postMessage` calls and checks go through it; the wire format is unchanged. *Direct calls not replaced (yet):* they need an answer at once, which a message can't give. The WORKSPACE reads an item's newest query string before its message arrives (Undo, the link), renumbers inside `changeItems` so no message carries old numbers, and its click guard must decide synchronously whether an item has a scope edit open; an item asks `otherScopeEditIsOpen` before it starts one. Making these asynchronous risks races (fast Undo, WebKit). Options for later: one small, documented item interface for the synchronous reads, or items that push their state to the WORKSPACE.
3. **Add the host interface** (`hosts/standalone-host.js`, `hosts/workspace-host.js`) and replace the `if (ws)` branches.
   *Done.* Both hosts have the same interface (listed at the top of `standalone-host.js`), and `editor.js` chooses one, once, as `editorHost`. The link writing of the EDITOR opened directly (the pause, Back and Forward) and the item's link, messages and look moved into them. The item scripts run their set-up through `editorHost.setUpItem`, `editor/unfinished-edit.js` through `setUpStandalone`. The hosts get their window and protocol passed in, so they are unit-tested with fake windows. Left as it was: the inline script in the head of the EDITOR (the item's look before anything shows, before any other script), and the synchronous calls of step 2, now behind `otherScopeEditIsOpen` and `askBeforeScopeEdit` of the workspace host.
4. **Turn the warnings into a rule list** (`core/rules/`), with the database findings in the same interface.
   *Done.* One file per rule (quotes, round and square brackets, double operators, ambiguous AND/OR, database syntax) and the list in `core/rules/index.js`, with its interface at the top: `{id, kind, check(query) → findings}`, plus `breaksStructure` (quotes, brackets: no ambiguity check, no scope edit) and `needsStructure` (ambiguous AND/OR). A finding's `key` names its warning element. The checks now run on the query text and the syntax tree instead of the rendered DOM; the ambiguous ANDs and ORs are marked through the renderer (`renderTree(tree, marks)`). Accepting a scope edit uses the same rules (`structureFindings`). The database rule wraps `MedsyntaxDatabases.findings` unchanged. Compared with the old checks on about 200,000 queries (the fixtures and random ones): the same warnings, marks and scope-edit switch. Left as it was: `hasUnbalancedSyntax` in `references.js`, a copy of the structure rules, because the WORKSPACE does not load the rules.
5. **Split `workspace.js`** into an item-list model (order, Undo, `changeItems`), the link state (`url-state.js`) and the view.
   *Done.* `workspace/item-list.js` (`MedsyntaxItemList`) is the list as data: order, the mapping of references when the order changes (`changeItems` takes a `renumber` callback), Undo, and an item's title and query, read from its query string. `infra/url-state.js` (`MedsyntaxUrlState`) reads and writes the link, with the retry after Safari's limit in `createLinkWriter(window)`. Both have no DOM and are unit-tested in Node (`unit/workspace-list.test.js`). `workspace.js` (about 960 lines, was 1,036) keeps the view: elements, iframes, buttons, keys and messages. The link format is unchanged. Left as it was: `items` is still a global array in `workspace.js`, and it still reads an item's newest state directly (`currentQueryString`, step 2).
6. **Switch to ES modules** (`<script type="module">`), replacing inline `on…` handlers with `addEventListener`. Update the script-order rules in `CLAUDE.md`.
   *Dropped* (December 2026). Steps 1–5 already gave the layers; this step would mostly change how the files are loaded, and it would stop the EDITOR from opening from disk (see below). In a check with Chromium, Firefox and WebKit, the EDITOR opened from `file://` worked in all three (query, visualisation, link), so that is a working use that modules would end. The WORKSPACE did not work from `file://` in any of them (origin `null` blocks its messages and its calls into items, and Chromium blocks the icons), with or without modules. The scripts stay classic, with one global namespace per file where they have one.
7. **Split `editor.js`** further, with classic scripts: the query clean-up, the scope editor, the link state, the warnings view and the clipboard.
   *Done.* `editor.js` (about 230 lines, was 523) keeps the start-up, `syntaxCheck` and the buttons. `core/clean-query.js` has no DOM; the alerts about replaced quotes stay in `syntaxCheck`. `ui/scope-editor.js` is one object with its state inside (`scopeEditor`), which gets its target and what to do on confirm and cancel passed in; the item scripts and `unfinished-edit.js` go through it. `editor/link-state.js` holds the state of the link (`editorLink`) and gets its window and host passed in. `ui/warnings-view.js` shows the findings, `infra/clipboard.js` copies. The clean-up and the link state are unit-tested in Node. Changed on the way: the copy buttons' tooltip shows the query as text, so HTML in it no longer runs there; and hovering over a scope stops at its last neighbour instead of recursing until the browser gives an error (about 0.1 ms per hover instead of 16, with the same parts highlighted). Left as it was: the inline `on…` handlers, the global `stringLatestString` (`item-references.js` sets it), and the WORKSPACE's own look-up of `#dynamic-input` in an item (step 2).

## Open points

None of these is planned yet.

- **Direct calls between the WORKSPACE and its items** (step 2): `settleScopeEdit`, `resumeScopeEdit`, `cancelPendingScopeEdit`, `renumberItemReferences`, `itemQueryString`, `itemIsReady` and `#dynamic-input`, and from an item `otherScopeEditIsOpen` and `askBeforeScopeEdit`. One small, documented item interface is the safest option; messages risk races.
- **`editor/item-keyboard.js`** holds the keyboard tree, its marker and the scope edits of an item: three parts that could be separate files.
- **`workspace/workspace.js`** is still the whole view, with `items` as a global array.
- **`hasUnbalancedSyntax`** in `references.js` copies the structure rules of `core/rules/`, because the WORKSPACE does not load them.
- **`stringLatestString`** is a global of `editor.js` that `item-references.js` sets.
- **The inline `on…` handlers** need global functions. Replacing them adds little without ES modules.

## ES modules: consequences (why step 6 was dropped)

- **A server is needed.** Browsers refuse module scripts from `file://` pages (origin `null`), so the EDITOR no longer opens by double-clicking. The WORKSPACE already needs a server. `npm start` (`server.js`) and GitHub Pages are unaffected.
- **Any static host works** (GitHub Pages, Netlify, Cloudflare Pages, Apache, nginx, S3), as long as it serves `.js` as `text/javascript`. Keep the `.js` extension rather than `.mjs`.
- **Relative imports with the extension** (`import {parse} from './core/parser.js'`), so the pages keep working under a sub-path. No bare names.
- **Modules are deferred and not global.** The rule that `<script>` tags must stay below the elements they need no longer applies, and inline `on…` handlers can't reach module functions.
- **One request per module.** On HTTP/2 a few dozen small files are no problem.
- **Browser support:** every current browser has supported modules since about 2018.

## What to avoid

Classes everywhere, a framework, or dependency-injection plumbing. Small modules with plain functions, plus one interface for hosts and one for rules, give most of the benefit.
