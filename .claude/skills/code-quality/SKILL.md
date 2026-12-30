---
name: _code-quality
description: Measure the code quality of our own scripts in site/scripts/ (npm run code-quality) per function — cognitive complexity, cyclomatic complexity, NPath, nesting and exits — report the functions over a limit, and, with a commit or branch, what a change did to them. Use when asked about code quality or complexity, or to measure the effect of a refactor.
argument-hint: "[commit, branch or tag to compare against, e.g. main; or a file or function to look at]"
---

What to compare against or look at, from the user: `$ARGUMENTS`. If empty: with changes in `site/scripts/` (committed or not), compare against `develop` on a feature branch, and against `main` on `develop` (what the next release changes); otherwise report the current state only.

`tools/code-quality/metrics.mjs` measures, `tools/code-quality/report.mjs` prints (see their entries in `CLAUDE.md`; the definitions of the metrics are at the top of `metrics.mjs`). It reads the code with the TypeScript parser and runs none of it. Never change the metrics or their limits here: that belongs in `tools/code-quality/`, with `unit/code-quality.test.js`.

The metrics, per function (a named function, method or arrow function, and `(module)` for a module's top-level code; an anonymous callback counts for the function it is written in, one level deeper):

- **cognitive** (SonarSource): every `if`, `?:`, loop, `switch` and `catch` adds 1, plus 1 for each level of nesting it sits in; `else` adds 1; each run of `&&`, `||` or `??` adds 1. Limit 15.
- **cyclomatic** (McCabe): the number of independent paths: 1 plus every `if`, `?:`, loop, `case`, `catch`, `&&`, `||`, `??`. Limit 10.
- **npath** (Nejmeh): the number of possible execution paths; branches in a row multiply. Limit 200.
- **nesting**: the deepest stack of `if`s, loops, `switch`es, `catch`es and anonymous functions. Limit 4.
- **exits**: each `return` and `throw`, plus 1 for finishing normally. Limit 4.

1. Run from the repo root (in a worktree: from the worktree, which needs `node_modules`; `npm install` if it has none). For the current state:

   ```bash
   npm run code-quality
   ```

   To compare (a commit, branch or tag; it measures that commit's `site/scripts/` from `git archive`, and the working tree, uncommitted changes included, as "after"):

   ```bash
   npm run code-quality -- --compare main
   ```

   `--top 20` lengthens the top lists, `--json` gives all the data (per function, the summaries, and with `--compare` the changes). If it fails, report the error and stop.
2. If the user named a file or function, find it in `npm run -s code-quality -- --json` and read its source, so you can say where its points come from (which branches, which nesting).

Then report, short:

- The commit (and whether the tree had uncommitted changes), the number of functions, and per metric the median, the max and how many are over the limit. Leave out totals and means of `npath`: one function with a huge NPath dominates them.
- The functions over a limit, worst first, with `file:line`, name and the metrics over. `(module)` of a page's entry or view module counts every callback registered at its top level: say so when it tops the list, rather than calling it one function to split.
- With a comparison: the change in the summary (median, max, over limit per metric), the changed functions that rose or fell most, functions that newly crossed a limit or dropped below one, and new functions over a limit. Say plainly whether the change made the code simpler, more complex, or neither.
- What the user asked about, if anything.

These are measurements, not rules: no test or hook fails on them. Don't change any code because of them unless the user asks.
