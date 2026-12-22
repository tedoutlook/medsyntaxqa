---
name: .test-everything
description: Run every test - the unit tests, the timing tests, all Playwright tests in all browsers (Chromium, Firefox and Safari/WebKit), and Bombadil fuzzing of the EDITOR and the WORKSPACE.
disable-model-invocation: true
---

Run every kind of test from the repo root, **one after another** (Bombadil and Playwright at once would compete for the CPU and give timing failures that aren't real). Together they take about 23 minutes, in this order: the quick and deterministic steps first, the random one last. Run the long steps **in the background** and wait for each to finish before starting the next.

Always run exactly these commands, also if the user typed something after the skill's name: no spec file, `-g`, `--project`, time limit or other options. If the user typed something, say that it was ignored. Don't change files in `site/`, `unit/`, `bombadil/`, `playwright/`, `playwright.config.js` or `server.js`, or switch branches, while it runs.

## 1. Unit tests (about a second)

```bash
npm run unit-test
```

## 2. Timing, all browsers (about a minute)

```bash
npm run pw-timing
```

The timing tests (`playwright/timing.spec.ts`), one at a time, against the budgets of `playwright/timing-budgets.ts`. Each test prints its durations. They are calibrated on one machine (`calibratedOn` in the budgets): on another one a failure can mean the machine, not the app. Second, on a machine that has been idle: before Playwright and Bombadil keep it busy.

## 3. Playwright, all browsers (about 11 minutes)

```bash
PLAYWRIGHT_HTML_OPEN=never npm run pw-test -- --reporter=list,html
```

`PLAYWRIGHT_HTML_OPEN=never` keeps a failed run from opening the report and waiting. The report is still written, for `/.pw-report`. The config uses the server that is already running (`reuseExistingServer`), or starts `server.js` itself.

## 4. Bombadil fuzzing (about 10 minutes)

Bombadil needs the dev server and doesn't start it. Check whether one is running:

```bash
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/workspace/
```

If that doesn't print `200`, start `npm start` in the background, wait until the check prints `200`, and stop that server (by its own task or process id) when all steps are done. Leave a server that was already running alone.

Then, one after the other, each in the background (5 minutes each, 3 browsers at once):

```bash
npm run bombadil-fuzz
```

```bash
npm run bombadil-fuzz-workspace
```

Each prints `PASSED` or `FAILED` at the end. Any violation, run that errored or worker that crashed fails it. It keeps only the traces of failing runs, in `bombadil-traces/`. Last, because it is random: a failure there needs looking into, as a trace, not just a rerun.

Run every step, also when an earlier one fails, so the report covers everything.

## Report

Start with one line per step: passed or failed.

- **Unit tests:** the counts (passed, failed), and each failure with its test name, file and the error in short.
- **Timing:** the counts (passed, failed), and each failure with its browser, wait, case and duration against its limit. Say when the machine differs from `calibratedOn`.
- **Playwright:** the counts, in total and per browser: passed, failed, skipped. Each failure with its browser, test title, `file:line` and the error in short; say whether it fails in every browser or only in some. Tests marked `test.fail(true, 'Known bug: …')` are expected to fail and count as passed. If one passes unexpectedly, the bug may be fixed: say that its `test.fail` line can be removed.
- **Bombadil fuzzing**, per page: passed or failed, the number of runs, each violated property with its runs, each run that errored or worker that crashed, and the `npx bombadil browser inspect <trace>` command of each kept trace. Fuzz traces don't replay or shrink, so don't try.

If a step is stopped, say how far it got, and that this is not a result.

Don't change tests or code, or run `--update-snapshots`, only to make a run pass, unless the user asked for that.
