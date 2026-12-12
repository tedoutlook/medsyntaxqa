---
name: .test-everything
description: Run every test - the unit tests, Bombadil on the EDITOR and the WORKSPACE, and all Playwright tests in all browsers (Chromium, Firefox and Safari/WebKit).
disable-model-invocation: true
---

Run every kind of test from the repo root, **one after another** (Bombadil and Playwright at once would compete for the CPU and give timing failures that aren't real). Together they take about 15 minutes. Run the long steps **in the background** and wait for each to finish before starting the next.

Always run exactly these commands, also if the user typed something after the skill's name: no spec file, `-g`, `--project`, time limit or other options. If the user typed something, say that it was ignored. Don't change files in `site/`, `unit/`, `bombadil/`, `playwright/`, `playwright.config.js` or `server.js`, or switch branches, while it runs.

## 1. Unit tests (about a second)

```bash
npm run unit-test
```

## 2. Bombadil (about 5 minutes)

Bombadil needs the dev server and doesn't start it. Check whether one is running:

```bash
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/workspace/
```

If that doesn't print `200`, start `npm start` in the background, wait until the check prints `200`, and stop that server (by its own task or process id) when all steps are done. Leave a server that was already running alone.

Then, one after the other, each in the background:

```bash
npm run bombadil
```

```bash
npm run bombadil-workspace
```

Each stops at its first violation. A run that reaches its time limit without one has passed.

## 3. Playwright, all browsers (about 8 minutes)

```bash
PLAYWRIGHT_HTML_OPEN=never npm run pw-test -- --reporter=list,html
```

`PLAYWRIGHT_HTML_OPEN=never` keeps a failed run from opening the report and waiting. The report is still written, for `/.pw-report`. The config uses the server that is already running (`reuseExistingServer`), or starts `server.js` itself.

Run every step, also when an earlier one fails, so the report covers everything.

## Report

Start with one line per step: passed or failed.

- **Unit tests:** the counts (passed, failed), and each failure with its test name, file and the error in short.
- **Bombadil**, per spec (EDITOR, WORKSPACE): passed (time limit reached, no violation) or the violated property, after how long, and the trace path and reproduce command it printed. `npx bombadil browser inspect <trace>` shows the trace.
- **Playwright:** the counts, in total and per browser: passed, failed, skipped. Each failure with its browser, test title, `file:line` and the error in short; say whether it fails in every browser or only in some. Tests marked `test.fail(true, 'Known bug: …')` are expected to fail and count as passed. If one passes unexpectedly, the bug may be fixed: say that its `test.fail` line can be removed.

If a step is stopped, say how far it got, and that this is not a result.

Don't change tests or code, or run `--update-snapshots`, only to make a run pass, unless the user asked for that.
