---
name: _build-desktop
description: Build the site with deploy/build.sh into a new folder on the Desktop, ready to upload to a web server (FTP).
argument-hint: "[commit or branch, default HEAD]"
disable-model-invocation: true
---

Commit or branch to build, from the user: `$ARGUMENTS`. If empty, use `HEAD`.

`deploy/build.sh` does the whole build, the same one GitHub Pages gets. Never copy, rename or change files of the build here: a change to the build belongs in `deploy/`.

1. Read the comment at the top of `deploy/build.sh`. If its usage no longer fits the command below, follow the script, and tell the user that this skill needs an update.
2. Run `git status --short -- site deploy`. The site is built from a commit, so uncommitted changes in `site/` are not in it. If there are any, say so in the report; don't commit them.
3. Run from the repo root, with `<commit>` replaced:

   ```bash
   commit=$(git rev-parse --verify "<commit>^{commit}") &&
   target="$HOME/Desktop/medsyntax-build-${commit:0:12}" &&
   if [ -e "$target" ]; then
       echo "Already there: $target"
   else
       work=$(mktemp -d) &&
       deploy/build.sh "$work/published" "$commit" &&
       mv "$work/published" "$target" &&
       echo "Ready: $target" && find "$target" -type f | wc -l
   fi
   ```

   It builds in a temporary folder first, so a failed build never ends up on the Desktop. Earlier commits are left out on purpose: the web server still has the files of earlier uploads.
4. If the folder was already there, leave it as it is: it is named after the same commit. Never delete or overwrite it unless the user asks.
5. Open the folder in Finder: `open "<folder>"`.

Then report:

- The folder, the commit (`git log -1 --oneline <commit>`) and the number of files. If the build failed, its error instead.
- How to upload: the contents, not the folder itself; `index.html`, `privacy.html` and `workspace/index.html` last, so no page asks for files that aren't there yet. Leave the versioned files of earlier uploads on the server for a while, for cached pages and open tabs. Never mirror or clean up the web folder: `matomo/` on the server holds our statistics and is not in the build (`product-development/MATOMO.md`).

- To end with: after the upload, run `/_medsyntax.org-smoke-test` to check the live EDITOR.

Don't upload anything.
