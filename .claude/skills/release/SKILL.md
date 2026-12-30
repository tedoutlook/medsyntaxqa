---
name: _release
description: Release what is on develop - merge it into main, run every test, push main (which publishes the site on GitHub Pages), tag it with a GitHub release, and build the folder for the SFTP upload. Pushes without asking again when every test passes. About 25 minutes.
disable-model-invocation: true
---

Releases everything on `develop`. The user starting this skill is their approval for the merge, the pushes of `main`, `develop` and the tag, and the GitHub release, on the conditions below. Anything else still needs their yes.

Ignore anything the user typed after the skill's name, and say so.

Run it from the repo root of the checkout that has `node_modules`, the steps in this order. Never force a push, use `--no-verify`, or change code, tests or snapshots to get further. When a step says stop: do nothing of the later steps, and say why, what has been done and what hasn't.

## 1. Check

```bash
git fetch origin --tags || echo "STOP: could not fetch"
[ -d node_modules ] || echo "STOP: no node_modules here"
[ -z "$(git status --porcelain)" ] || echo "STOP: uncommitted changes"
git worktree list --porcelain | awk -v here="$(git rev-parse --show-toplevel)" '
    /^worktree /{tree = substr($0, 10)}
    /^branch refs\/heads\/(main|develop)$/ && tree != here {print "STOP: " $2 " is checked out in " tree}'
git merge-base --is-ancestor origin/develop develop || echo "STOP: develop is behind origin/develop, or has diverged from it"
git merge-base --is-ancestor origin/main develop || echo "STOP: origin/main has commits that develop lacks"
[ -z "$(git log --no-merges --format=%h main --not origin/main develop)" ] || echo "STOP: main has commits that are not on develop"
[ -n "$(git log --format=%h origin/main..develop)" ] || echo "STOP: nothing to release"
for pid in $(lsof -ti tcp:8080 -sTCP:LISTEN); do
    folder=$(lsof -a -p "$pid" -d cwd -Fn | sed -n 's/^n//p')
    [ "$folder" = "$(git rev-parse --show-toplevel)" ] || echo "STOP: port 8080 is served from $folder"
done
echo "origin/main: $(git rev-parse origin/main)"
```

Stop on any `STOP`. Don't solve it yourself: a commit on `main` that `develop` lacks (an urgent fix) must be merged into `develop` first, and a server on port 8080 in another folder would have the tests run against another version of the site; only the user stops it.

Remember the commit of `origin/main` for step 5. A local `develop` ahead of `origin/develop` is fine: step 5 pushes it. So is a merge commit on the local `main` that isn't pushed: an earlier release whose tests failed.

## 2. Show what is in it

```bash
git log --oneline --no-merges origin/main..develop
git diff --stat origin/main develop
```

Show the user the commits and the draft of the release notes. The notes go on a public page: no names of people, addresses or other private details. British spelling.

- First what users notice, a short list in plain words. Say so if there is nothing.
- Then changes to tests, tools and docs, in one or two lines.

Don't wait for an answer: the user can correct the notes while the tests run.

## 3. Merge into main

```bash
git switch main && { git merge --ff-only refs/remotes/origin/main 2> /dev/null || true; } && git merge --no-ff refs/heads/develop -m "Merge branch 'refs/heads/develop'"
```

Add the attribution lines this session asks for to the merge message, with a second `-m`. "Already up to date" for `develop` is fine after an earlier release whose tests failed: test that commit again.

On a conflict: `git merge --abort`, `git switch develop`, report the files, and stop. The fast-forward fails only when `main` still has the merge of an earlier release whose tests failed; that is fine, because `develop` holds everything of `origin/main` (step 1).

Remember the commit (`git rev-parse HEAD`): that is what is tested, pushed and tagged.

## 4. Test

Run every step of `.claude/skills/test-everything/SKILL.md`, exactly as written there, and report as it says. These are the tests that `CLAUDE.md` asks for before a push to `main`.

When a step fails or is stopped: run the other steps, as it says there, then `git switch develop`, report, and stop. Don't run a step again to get a pass. The fix goes to `develop` through a feature branch, and the next `/_release` merges it on top; the merge commit on the local `main` can stay.

## 5. Push

Only when every step passed. With the commits of steps 3 and 1 filled in:

```bash
commit=<tested commit>
before=<origin/main of step 1>
git fetch origin &&
if [ "$(git rev-parse HEAD)" != "$commit" ] || [ "$(git branch --show-current)" != main ]; then echo "STOP: not on the tested commit"
elif [ -n "$(git status --porcelain)" ]; then echo "STOP: uncommitted changes"
elif [ "$(git rev-parse refs/remotes/origin/main)" != "$before" ]; then echo "STOP: origin/main has moved"
else git push origin "${commit}:refs/heads/main"
fi
```

Stop on any `STOP`, or when the push is refused. After it, bring `develop` level, so the next release starts from here:

```bash
git switch develop && git merge --ff-only refs/heads/main && git push origin refs/heads/develop:refs/heads/develop
```

If that fails, because `develop` got new commits in the meantime, say so and go on: the release itself is not affected.

## 6. Follow the deploy

The push starts `.github/workflows/static.yml`. Find its run for this commit (it can take a few seconds to appear), and wait for it in the background:

```bash
gh run list -R tedoutlook/medsyntaxqa --workflow=static.yml --commit <tested commit> --json databaseId,status,url
```

```bash
gh run watch <id> -R tedoutlook/medsyntaxqa --exit-status
```

If the deploy fails: report the failed step (`gh run view <id> -R tedoutlook/medsyntaxqa --log-failed`), and stop. `main` is pushed then, but the site still runs the version before it, so no tag, release or build.

## 7. Tag and GitHub release

```bash
commit=<tested commit>
tag="release-$(date +%F)"
number=2
while git rev-parse -q --verify "refs/tags/$tag" > /dev/null; do
    tag="release-$(date +%F)-$number"
    number=$((number + 1))
done
git tag -a "$tag" "$commit" -m "Release $tag" && git push origin "refs/tags/$tag" && echo "Tagged: $tag"
```

Write the notes, with the user's corrections, to a file in the scratchpad (never in the repo), then:

```bash
gh release create <tag> -R tedoutlook/medsyntaxqa --verify-tag --title "<tag>" --notes-file <file>
```

Always with `-R`: this repository is a fork, and `gh` could pick the original one.

## 8. Build for the SFTP upload

Follow `.claude/skills/build-desktop/SKILL.md` for the tested commit. Upload nothing: that is the user's own step.

## 9. Report

- One line per test step, then what `/_test-everything` asks for.
- The commit, and the links of the deploy and the GitHub release.
- The folder on the Desktop, and how to upload it, as `/_build-desktop` says (the pages last, and never mirror or clean up the web folder: `matomo/`).

End by asking the user to upload the build to www.medsyntax.org with SFTP, and then to run `/_medsyntax.org-smoke-test`.
