---
name: .pw-test-chromium
description: Run the Playwright tests (all, or a file / -g pattern) in Chromium only. Use after changing the EDITOR, the WORKSPACE, site/scripts/ or tests, or when asked to run the tests.
argument-hint: "[spec file] [-g pattern] [other playwright options]"
---

Run from the repo root (the config starts `server.js` on its own):

```bash
PLAYWRIGHT_HTML_OPEN=never npm run pw-test-auto -- --reporter=list,html --project=chromium $ARGUMENTS
```

`PLAYWRIGHT_HTML_OPEN=never` keeps a failed run from opening the report and waiting. The report is still written, for `/.pw-report`.

`pw-test-auto` (`playwright/run-tests.mjs`) runs on the remote Playwright server in `PW_REMOTE_SERVER_IF_UP` (from `.claude/settings.local.json`) when it answers, and locally otherwise; its first line says which. A remote run is two runs: everything except the screenshot specs remotely, then `editor-layout` and `workspace-layout` locally (their report is in `playwright-report-layout/`); a run limited to other specs has no tests in one of them, which is fine. Add up both runs' counts, and say whether it ran remotely.

This is for Chromium only. If the user asked for other browsers, or this is the run before a commit (`CLAUDE.md`), use `npm run pw-test-auto` as in `/.pw-test-all` instead.

Then report:

- The counts: passed, failed, skipped.
- Each failure with its test title, `file:line` and the error in short.
- Tests marked `test.fail(true, 'Known bug: …')` are expected to fail and count as passed. If one passes unexpectedly, the bug may be fixed: say that its `test.fail` line can be removed.

Don't change tests or code, or run `--update-snapshots`, only to make a run pass, unless the user asked for that.
