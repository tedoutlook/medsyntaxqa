---
name: _bombadil-fuzz
description: Fuzz the EDITOR and the WORKSPACE with Bombadil - many short runs, 3 browsers at once, 5 minutes per page by default (optionally another time, e.g. /_bombadil-fuzz 30m).
disable-model-invocation: true
---

Fuzz both pages with `bombadil browser fuzz` (experimental), the EDITOR first, then the WORKSPACE. Each runs **in the background**, one after the other: both at once would compete for the CPU and give violations that aren't real.

## Time

If the user typed a time after the skill's name (a number with `s`, `m`, `h` or `d`, such as `30m`), use it for each page; otherwise 5 minutes. Ignore anything else they typed, and say so.

## Server

Bombadil needs the dev server and doesn't start it. Check whether one is running:

```bash
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/workspace/
```

If that doesn't print `200`, start `npm start` in the background, wait until the check prints `200`, and stop that server (by its own task or process id) when both pages are done. Leave a server that was already running alone.

## Run

One after the other, each in the background (add `-- <time>` only when the user gave one, e.g. `npm run bombadil-fuzz -- 30m`):

```bash
npm run bombadil-fuzz
```

```bash
npm run bombadil-fuzz-workspace
```

Run the WORKSPACE also when the EDITOR fails. Don't change files in `site/` or `bombadil/`, or switch branches, while they run.

## Report

Per page, from what the script printed: passed or failed, the number of runs, each violated property with its runs, each run that errored or worker that crashed, and the `npx bombadil browser inspect <trace>` command of each kept trace.

Then stop. Don't replay or shrink a trace (fuzz traces diverge on `--reproduce` and don't shrink), and don't change tests or code, unless the user asks.
