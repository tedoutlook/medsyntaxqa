# Plan: cognitive and cyclomatic complexity

A plan, not built yet, to bring every function over the cognitive limit (15) or the cyclomatic limit (10) of `npm run code-quality` (`tools/code-quality/`) back under them. Measured on 2026-12-22 at commit `d4fa8f3` (with import and export): 498 functions, 7 over the cognitive limit, 11 over the cyclomatic limit.

Only refactoring: no change in behaviour. Each step extracts named functions or replaces a `switch` with a lookup table. Functions over only the NPath or exits limit (`syntaxCheck`, `onTreeKey`, `resolveQueries.referenceProblem`, `MedsyntaxRenderTree.renderPart`) are out of scope.

Remeasure before starting: the numbers below go stale as the code changes.

## The functions

| Function | Cognitive | Cyclomatic |
|---|---|---|
| `workspace/workspace.js` `(module)` | 36 | 45 |
| `databases.js` `MedsyntaxDatabases.syntaxSpans` | 27 | 17 |
| `workspace/workspace-file.js` `parseCsv` | 26 | 14 |
| `core/parser.js` `MedsyntaxParser.pairBrackets` | 25 | 15 |
| `editor/item-keyboard.js` `setUpItemKeyboard` | 23 | 20 |
| `workspace/workspace-file.js` `readJson` | 16 | 17 |
| `core/rules/brackets.js` `MedsyntaxBracketRules.orderProblems` | 16 | 10 |
| `editor/item-keyboard.js` `resumeScopeEdit` | 13 | 12 |
| `editor/item.js` `updateQueryView` | 14 | 11 |
| `editor/item-keyboard.js` `onScopeKey` | 9 | 11 |
| `editor/unfinished-edit.js` `setUpUnfinishedEdit` | 13 | 11 |
| `workspace/unfinished-edit.js` `askBeforeScopeEdit` | 13 | 11 |

## Steps

1. **`workspace/workspace.js` `(module)`.** The tool counts every anonymous callback registered at the top level for `(module)`, so this is not one function. Naming the callbacks fixes most of it:
   - the `#item-list` click handler becomes `onCardButtonClick`, and its `switch` of 13 cases a table `cardActions = {reload, edit, copy, …}`, so it stays under 10 itself;
   - the `message` handler becomes `onItemMessage`, also with a table (`itemMessageHandlers[type](item, payload)`);
   - the digit `keydown` handler becomes `onNumberKey`, with a check `isNumberShortcut(event)`;
   - the database `change` handler becomes `onDatabaseChange`.
2. **`editor/item-keyboard.js` `setUpItemKeyboard`.** Pull its anonymous listeners out into named functions: `stopComposingEnter`, `onItemKey` (the dynamic input, or Escape in the query box), `onDigitKey`, `onVisualisationMousedown`, `onBackgroundClick`.
3. **`databases.js` `syntaxSpans`.** Keep `add`, `each` and the order of the families (spans taken earlier block later ones). The square-bracket branch becomes `squareBracketSpan(r, m)`, which returns `[fam, kind, pos, len, code]`. The Europe PMC, Scopus and Ovid heading callbacks become named functions that take `add`.
4. **`core/parser.js` `pairBrackets`.** Split into `pairByKind(flat)` (the first loop) and `unpairCrossing(flat, partners)` (the second). A closing bracket in the second loop gets its own helper, `closeBracket(nesting, token, partners)`.
5. **`core/rules/brackets.js` `orderProblems`.** A table `openerOf = {')': '(', ']': '['}` and a helper for a closing bracket.
6. **`editor/item.js` `updateQueryView`.** Making the empty item's input and its two listeners becomes `createEmptyQueryInput(target)`.
7. **`editor/item-keyboard.js` `resumeScopeEdit`.** Extract `nodesToResume(pending)` (the old nodes, else the scope at the same place, else null) and `focusEmptyInput()`.
8. **`editor/item-keyboard.js` `onScopeKey`.** Extract `goesUp(key, index, parent)`, the condition for going up at an edge.
9. **Both `unfinished-edit.js` files.**
   - `editor/unfinished-edit.js` `setUpUnfinishedEdit`: name the click handler `holdButtonClick`, with `buttonToHold(event)`, and the close handler `onDialogClose`.
   - `workspace/unfinished-edit.js` `askBeforeScopeEdit`: extract `mayWait(item)` and `waitForOtherEdits(item)`.
10. **`workspace/workspace-file.js` `parseCsv`.** Move a quoted field into `readQuotedField(text, index)`, which returns the field and the index after its closing quote (or null for a quote that is never closed), and the length of a line end (CRLF, LF or CR) into `lineEndLength(text, index)`.
11. **`workspace/workspace-file.js` `readJson`.** Split into `jsonHeaderError(file)` (not an object, not ours, or a newer version: the error, or null) and `jsonRows(items)` (the rows, or the error of the first query that is not text). `readJson` keeps the parsing and the database. This also brings its 7 exits down. Covered by the cases of `unit/cases/workspace-files.json`.

## Checks

- On a feature branch in a worktree, from the latest `develop`.
- After each step: the unit tests (they run on their own after every edit: the cases of `unit/cases/` for the parser, rules and databases, and the type check), and `npm run code-quality -- --compare main` to see what the step did.
- `npm run code-map`: no new exports nobody imports, and no import cycles.
- Before committing: the Playwright tests in all browsers (`npm run pw-test`), because the change touches `site/`.
