---
name: .code-map
description: Build the code map (npm run code-map), the interactive map of our own scripts in site/scripts/ for refactoring, open it in the browser, and report its counts and findings.
argument-hint: "[module, function or finding kind to look at, e.g. editor/item.js, syntaxCheck, unused]"
disable-model-invocation: true
---

What to look at, from the user: `$ARGUMENTS`. If empty, report the overview only.

`tools/code-map/` does the whole build (see its entry in `CLAUDE.md`). Never change the map's page or data here: a change to the map belongs in `tools/code-map/`, with `unit/code-map.test.js`.

1. Run from the repo root (in a worktree: from the worktree, which needs `node_modules`; `npm install` if it has none):

   ```bash
   npm run code-map
   ```

   It writes `code-map/index.html` (git-ignored) and prints the counts. If it fails, report the error and stop.
2. Open the page: `open code-map/index.html`. It is one file that loads nothing else, so it opens from disk.
3. For the details of the findings, print them from the extractor (the same data the page shows):

   ```bash
   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --input-type=module -e "
   import {extract} from './tools/code-map/extract.mjs';
   const {findings} = await extract({root: 'site/scripts', testDirs: ['playwright']});
   console.log(JSON.stringify(findings, null, 1));
   "
   ```

   Its counts should match what step 1 printed. If they don't, trust step 1 and say so.

   The kinds: `cycles` (import cycles), `crossLayer` (calls against the layers in `defaultLayers` of `extract.mjs`), `topFanIn` and `topFanOut`, `unusedExports` (exports nobody imports, and no test reads), `testOnlyExports` (exports only Playwright tests read through `withModule`, with where), `uncalled` (functions nobody calls), `unresolved` (calls the map couldn't follow), `builtinOnUntyped` (built-in methods called on an untyped value).
4. If the user named a module, function or kind, look it up in that data (and, for a module or function, in its source) and report on it: what calls it, what it calls, its messages and direct calls, and the findings about it.

Then report:

- The commit the map was made at and the counts it printed.
- The findings that matter for refactoring: every import cycle (there should be none: `unit/import-cycles.test.js` fails on one) and cross-layer call (`hosts/standalone-host.js` using `stateInLink` of `editor/link-state.js` is known and on purpose, see `CLAUDE.md`), the exports nobody imports and the functions nobody calls, each with `file` and name. Check the source before calling one dead: a function used only by the other page through `infra/direct-calls.js` or a message, by a computed name (`obj[key]()`) or by a test the map doesn't follow (a module name built at run time), can look unused. `testOnlyExports` are not dead: report only their number, unless asked. Leave `unresolved` and `builtinOnUntyped` out unless asked: they are limits of the map, not of the code.
- What the user asked about, if anything.

Don't change any code because of the findings unless the user asks.
