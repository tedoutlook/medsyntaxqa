---
name: _commit-merge
description: Commit the work on the current feature branch, then merge that branch into the local develop. Runs all Playwright tests first when the commit touches the site or the tests.
argument-hint: "[commit message, or what the commit is about]"
disable-model-invocation: true
---

Commit message or subject from the user: `$ARGUMENTS`. If empty, write one from the changes, in the style of `git log` (a short imperative subject, then why, in British spelling).

## 1. Check the branch

- Run `git branch --show-current` and `git status -sb`.
- Stop if the branch is `main`, `develop` or anything else than a `feature/…` branch: say so, and commit nothing.
- If there is nothing to commit and the branch has no commits that `develop` lacks (`git log --oneline develop..HEAD`), say so and stop.

## 2. Pick what to commit

- Show the changed and untracked files. Commit the ones that belong to this branch's task. Leave changes that aren't part of it alone (`CLAUDE.md`), and ask the user if that is unclear.
- Never commit secrets (`.env`, `.claude/settings.local.json`, credentials), `test-results/` or `playwright-report/`.
- Screenshot baselines (`*-snapshots/*.png`): commit them only if they come from a full, passing run of all browsers (step 3) after the last change to the layout. Otherwise leave them out and say so.

## 3. Test before committing

If the commit or the branch (`git diff --name-only develop...HEAD` plus the files from step 2) touches `site/`, `playwright/`, `playwright.config.js` or `server.js`, run all tests in all browsers first, as in `/_pw-test-all`, **in the background** (about 8 minutes):

```bash
PLAYWRIGHT_HTML_OPEN=never npm run pw-test -- --reporter=list,html
```

Don't change files or switch branches while it runs. If anything fails, report it as `/_pw-test-all` does and **stop: no commit, no merge**. Tests marked `test.fail(true, 'Known bug: …')` that fail count as passed. Don't run `--update-snapshots` or change tests to make the run pass, unless the user asks.

Commits that touch none of these (docs, skills) need no test run.

## 4. Commit

Check the branch again (the user may have switched it), stage the files from step 2 by name (not `git add -A`), and commit. End the message with the attribution lines this session asks for.

## 5. Merge into develop

`main` is only for releases (see Conventions in `CLAUDE.md`): never merge a feature into it here.

1. `git switch develop`. If uncommitted changes block it, stop and say so. If another worktree has `develop` checked out, merge there (`git -C <path>`), if it has no uncommitted changes.
2. Merge with a merge commit, in the style of the existing ones:

   ```bash
   git merge --no-ff refs/heads/<branch> -m "Merge branch 'refs/heads/<branch>'"
   ```

   Add the same attribution lines to the merge message.
3. On a conflict: `git merge --abort`, `git switch <branch>`, and report the conflicting files. Don't resolve them unless the user asks.

## 6. Report

- The commit and the merge commit (`git log --oneline -3 develop`), and the files committed and left out.
- The test result, or that no run was needed.
- How far local `develop` is ahead of `origin/develop` (`git rev-list --count origin/develop..develop`), and which commits wait for a release (`git log --oneline --no-merges origin/main..develop`).

Don't push, and don't delete the feature branch, unless the user asks. Stay on `develop` afterwards.
