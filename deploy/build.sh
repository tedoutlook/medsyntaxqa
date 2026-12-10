#!/usr/bin/env bash
# Makes the folder that is published: the site of one commit (version-site.js), with the versioned files of earlier
# deploys next to it, for pages that are still cached and WORKSPACE tabs that are still open.
#
# Usage: deploy/build.sh <output folder> <commit> [<earlier commit>...]     (newest first)
#
# Each commit is built from git with its own version-site.js, so its files get the names they were published with.
# Only the new site must succeed: an earlier one that can't be built is left out, with a warning.
set -euo pipefail

output=$1
commit=$2
shift 2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

version_of() {
    echo "${1:0:12}"
}

# The site and the deploy scripts of a commit, in $work/<version>
export_commit() {
    local folder
    folder="$work/$(version_of "$1")"
    mkdir "$folder" && git archive "$1" | tar -x -C "$folder"
}

# The files of an earlier commit that its pages load
add_earlier() {
    local version source built file
    version=$(version_of "$1")
    source="$work/$version"
    built="$work/$version-built"
    export_commit "$1" || return 1
    if [ -f "$source/deploy/version-site.js" ]; then
        node "$source/deploy/version-site.js" "$built" "$version" || return 1
        (cd "$built" && find . -name "*-$version*" -prune -print) > "$work/files" || return 1
    else
        # From before version-site.js, with fixed names: only the newest of these can still be in use.
        [ ! -e "$output/scripts" ] || return 0
        built="$source/site"
        printf '%s\n' ./scripts ./style.css ./iframe.css ./workspace/style.css > "$work/files"
    fi
    while IFS= read -r file; do
        mkdir -p "$output/$(dirname "$file")" && cp -R "$built/$file" "$output/$file" || return 1
    done < "$work/files"
}

export_commit "$commit"
node "$work/$(version_of "$commit")/deploy/version-site.js" "$output" "$(version_of "$commit")"
echo "Built $(version_of "$commit")"

for earlier in "$@"; do
    if [ "$(version_of "$earlier")" = "$(version_of "$commit")" ]; then
        continue
    elif add_earlier "$earlier"; then
        echo "Earlier deploy $(version_of "$earlier"): its files are there, if still needed"
    else
        echo "::warning::The files of the earlier deploy $(version_of "$earlier") could not be added"
    fi
done
