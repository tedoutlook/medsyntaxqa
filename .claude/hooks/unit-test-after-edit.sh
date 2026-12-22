#!/bin/sh
# PostToolUse hook (Edit|Write): runs the unit tests (npm run unit-test) after
# Claude changes a file they can catch: site/ (not scripts/third-party/), unit/,
# deploy/, tools/, types/, server.js, playwright.config.js or a tsconfig (the type
# check, unit/typecheck.test.js, covers all of these).
# Silent when they pass. When they fail, it exits 2, so Claude gets the output
# and fixes it in the same turn. Registered in .claude/settings.json.

file=$(jq -r '.tool_input.file_path // .tool_response.filePath // empty')
[ -n "$file" ] || exit 0

# The repository the file is in (also a worktree under .claude/worktrees/).
dir=$(dirname "$file")
[ -d "$dir" ] || exit 0
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || exit 0

case "${file#"$root"/}" in
    site/scripts/third-party/*) exit 0 ;;
    site/*|unit/*|deploy/*|tools/*|types/*|server.js|playwright.config.js|tsconfig*.json) ;;
    *) exit 0 ;;
esac

if ! output=$(cd "$root" && npm run --silent unit-test 2>&1); then
    printf 'Unit tests failed after this change (npm run unit-test):\n\n%s\n' \
        "$(printf '%s\n' "$output" | tail -n 80)" >&2
    exit 2
fi
