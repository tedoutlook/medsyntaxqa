---
name: _update-test-tools
description: Update the test tools (Playwright and its browsers, Bombadil, StrykerJS, @types/node; check Node) to their newest versions on a new feature branch, then run every test as /_test-everything does, and StrykerJS. Writes the date of the update when all pass. About 23 minutes.
disable-model-invocation: true
---

The weekly update of the test tools. The pre-commit hook warns once the date in `tools/test-tools-updated` is more than 7 days old.

Ignore anything the user typed after the skill's name, and say so.

## 1. Branch

As in CLAUDE.md: `git status -sb`, `git fetch origin develop`, then `git switch --no-track -c feature/update-test-tools-<YYYY-MM-DD> origin/develop`. If local `develop` has commits that aren't on `origin/develop`, or uncommitted changes block the switch, stop and ask the user.

## 2. Update

```bash
npm run update-test-tools
```

It prints each tool's old and new version, and whether Node is the newest release of the major in `.nvmrc`. Node itself is not changed: if it is behind, say so and give the command the script printed; the tests still run on the local Node.

## 3. Test

Run every step of `.claude/skills/test-everything/SKILL.md` exactly as written there (unit tests, the timing tests, all Playwright tests in all browsers, Bombadil fuzzing of the EDITOR and the WORKSPACE), and report as it says. Also when nothing was updated: the tools' date then says the tests pass with them.

One exception to it: always restart the dev server, so every test runs against this branch's `server.js` and `site/`. Before Bombadil, if a server already answers on port 8080 (the check there prints `200`), stop it:

```bash
lsof -ti tcp:8080 -sTCP:LISTEN | xargs kill
```

Wait until the check no longer prints `200`, then start `npm start` in the background and wait until it prints `200` again. Stop this server (by its own task or process id) when all steps are done, as for a server you started yourself.

New browsers can change the timing too: the budgets of `playwright/timing-budgets.ts` were calibrated with the browsers in its `calibratedOn`. Report failures of the timing step as possibly the new browsers, and say that the budgets need calibrating again (`TIMING_CALIBRATE=1 npm run pw-timing`, which only the user decides on). New browsers can change the screenshots: report failures of `editor-layout.spec.ts` and `workspace-layout.spec.ts` as possible changes of the browser, and never run `--update-snapshots` unless the user asks. Bombadil's commands are experimental (`bombadil browser fuzz` most of all): when a Bombadil step fails because of the command itself (an unknown option, a changed output, or `tools/bombadil-fuzz.mjs` saying Bombadil ended without its summary), say that the CLI changed, apart from violations.

## 4. StrykerJS

`/_test-everything` doesn't run it, so check here that the new version still works (about 15 seconds):

```bash
npx stryker run
```

It passes when it exits with 0 and prints its table with a score per file. Report the total score next to the one in CLAUDE.md (Commands). A lower score is no failure: a new version can make other mutants. Say so, with the number of missed mutants. When the command itself fails (an unknown option, an error at the start), say that StrykerJS changed; that is a failed step.

## 5. Date

Only when every step passed:

```bash
date +%F > tools/test-tools-updated
```

Then say the branch is ready to commit and merge with `/_commit-merge` (`package.json`, `package-lock.json`, `tools/test-tools-updated`). Don't commit yourself.

When a step failed: write no date, commit nothing, and leave the branch as it is for the user to look at.
