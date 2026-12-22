# WORKSPACE import and export: requirements

Status: **built** (2026-12-22). See [As built](#as-built).

## Goal

Searchers want to keep a search strategy outside a link, edit and annotate it in Excel, and bring it back. The WORKSPACE exports all its queries to a file and imports them from one.

## Decisions

- **WORKSPACE only.** The EDITOR does not change.
- **Two formats: CSV and JSON.** Export lets the user choose; Import takes either.
- **Export holds every item**, in order, with the database choice. Not the view, not the colours.
- **The buttons are in the header section**, which is now called "Links, colours, import/export & help" ([WORKSPACE-HEADER-SECTION.md](WORKSPACE-HEADER-SECTION.md)), not next to Add. They stay in the minimal view, since the section does.
- Like every WORKSPACE button, an open scope edit first gets the unfinished-edit dialog (ITEM-9).
- **CSV for Excel.** Excel opens a CSV in columns only with the delimiter of its language: semicolons in Dutch and most other European languages, commas in English. Export offers both, each with a one-line hint on why to pick it, and JSON. The last choice is remembered in the browser.
- **The file name** is filled in as `medsyntax-YYYY-MM-DD-HHmm` and can be edited. The extension follows the format; characters a file name can't have are left out. Without a name, Export can't be clicked.
- **Import asks each time:** Append (after the queries that are here) or Replace all. When every item is clear, it only offers Import, which takes the place of the clear items.
- **References follow on Append:** `#1` in the file means the file's first query, so its references are renumbered to the numbers the queries get, and written in the form of the chosen database.
- **The database:** when the file has another one than the WORKSPACE, the dialog asks which to keep. The default is the WORKSPACE's, or the file's when the WORKSPACE has none. Keeping the file's changes the WORKSPACE's database, as the Database choice does (references in every item are rewritten).
- **All or nothing:** a file that can't be read gives a message saying why, and nothing changes.
- **No Undo for import:** the dialog is the confirmation, and it says Replace all can't be undone.

## Files

### CSV

- UTF-8 with a BOM (so Excel reads the accents), CRLF line ends, RFC 4180 quoting: a field with the delimiter, a quote, a line break or spaces at either end is quoted, quotes doubled.
- A header row `Number;Title;Query;Database` (with the chosen delimiter). Database is the database's name (`Embase`, `CINAHL (EBSCO)`), the same on every row, empty for none.
- A field Excel would take for a formula (starting with `=`, `+`, `-`, `@`, a tab or a CR) gets an apostrophe in front, which Import takes off again.

Reading:

- The encoding: UTF-8 (with or without a BOM), then Windows-1252 (Excel on Windows), and UTF-16 with a BOM (Excel's "Unicode text").
- The delimiter: a `sep=` first line, or the one of `;`, `,` and tab that gives the header a Query column.
- Columns by name (Title, Query, Database), in any order and case; others, Number among them, are ignored. The order of the rows counts. Without a Query column: a message.
- Rows without a title and query are left out, and the dialog says how many. More than one database: the first, with a note. An unknown database: none, with a note.

### JSON

```json
{
  "format": "medsyntax-workspace",
  "version": 1,
  "database": "embase",
  "items": [
    {"title": "Population", "query": "heart OR lung"}
  ]
}
```

`database` is an id of `MedsyntaxDatabases`, or `null`. A file with a higher version gives a message naming it.

### Limits

At most 5 MB and 500 queries. An Excel workbook (`.xlsx`) gets a message to save it as CSV first.

## As built

- `site/scripts/workspace/workspace-file.js`: the files, without DOM: writing (`exportText`, `defaultFileName`, `exportFileName`, `exportFormats`), reading (`readWorkspaceFile`, `parseCsv`, `fileTooBig`) and the references of imported queries (`importedQueries`). Unit-tested in `unit/workspace-file.test.js` and the cases of `unit/cases/workspace-files.json` (also in every browser, `playwright/logic-in-browsers.spec.ts`).
- `site/scripts/workspace/import-export.js`: the buttons and the two dialogs (`#export-dialog`, `#import-dialog`), the download (a Blob and `<a download>`) and the hidden file input `#import-file`. A file that can't be read after it was chosen (moved, changed, no permission) gives a message too.
- `site/scripts/workspace/workspace.js`: `exportedState`, `allItemsClear`, `chosenDatabase` and `importItems`, which adds the items through `changeItems` (Append) or takes the place of all (Replace all), and changes the database through the same path as the Database choice.
- Tests: `playwright/workspace-import-export.spec.ts` (export bytes and names, Append with references and chips, Replace all, the database question, every error, round trips through every format and every frozen link, unfinished edits, keyboard and dialogs, minimal view, loading items, 100 queries), screenshots of both dialogs in `workspace-layout.spec.ts`, offline in `offline.spec.ts`. Bombadil (`bombadil/workspace.spec.ts`) imports small files itself (made in the page, as the picker would give them) and checks the dialogs: `exportDialogCountsTheItems`, `exportNeedsAName`, `fileNameHasItsExtension`, `atMostOneModal`, `escapeClosesDialogs`, `listStaysUnderDialog`, `exportWaitsForOpenEdit`.
- Not done: a timing scenario for items getting ready after an import (`playwright/timing.spec.ts`), and files saved by a real Excel as test fixtures (the encodings are made by the tests instead). Open an export in Excel by hand (Dutch and English), save it, and import it back.
