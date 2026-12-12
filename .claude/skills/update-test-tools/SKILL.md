---
name: .update-test-tools
description: Update the test tools (Playwright and its browsers, Bombadil, @types/node; check Node) to their newest versions on a new feature branch, then run every test as /.test-everything does. Writes the date of the update when all pass. About 15 minutes.
disable-model-invocation: true
---

The weekly update of the test tools. The pre-commit hook warns once the date in `tools/test-tools-updated` is more than 7 days old.

Ignore anything the user typed after the skill's name, and say so.

## 1. Branch

As in CLAUDE.md: `git status -sb`, `git fetch origin main`, then `git switch --no-track -c feature/update-test-tools-<YYYY-MM-DD> origin/main`. If local `main` has commits that aren't on `origin/main`, or uncommitted changes block the switch, stop and ask the user.

## 2. Update

```bash
npm run update-test-tools
```

It prints each tool's old and new version, and whether Node is the newest release of the major in `.nvmrc`. Node itself is not changed: if it is behind, say so and give the command the script printed; the tests still run on the local Node.

## 3. Test

Run every step of `.claude/skills/test-everything/SKILL.md` exactly as written there (unit tests, Bombadil on the EDITOR and the WORKSPACE, all Playwright tests in all browsers), and report as it says. Also when nothing was updated: the tools' date then says the tests pass with them.

New browsers can change the screenshots: report failures of `editor-layout.spec.ts` and `workspace-layout.spec.ts` as possible changes of the browser, and never run `--update-snapshots` unless the user asks. Bombadil's commands are experimental: when a Bombadil step fails because of the command itself (an unknown option, a changed output), say that the CLI changed, apart from violations.

## 4. Date

Only when every step passed:

```bash
date +%F > tools/test-tools-updated
```

Then say the branch is ready to commit and merge with `/.commit-merge` (`package.json`, `package-lock.json`, `tools/test-tools-updated`). Don't commit yourself.

When a step failed: write no date, commit nothing, and leave the branch as it is for the user to look at.
