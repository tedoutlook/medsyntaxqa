#!/bin/sh
# Updates the test tools to their newest versions: Playwright (playwright and
# @playwright/test, same version, and its browsers), Bombadil
# (@antithesishq/bombadil), StrykerJS (@stryker-mutator/core and its
# tap-runner, same version) and @types/node for the Node major in .nvmrc.
# Node itself runs the unit tests (node --test): this script only checks it
# against the newest release of that major, and says how to update it.
#
# It does not write tools/test-tools-updated: the skill /_update-test-tools
# does that once every test passes with the new versions.
#
# Run from anywhere: npm run update-test-tools

set -e
cd "$(dirname "$0")/.."

node_major=$(tr -d ' \n' < .nvmrc)

versions() {
    node -e '
        const lock = require("./package-lock.json").packages;
        for (const name of ["playwright", "@playwright/test", "@antithesishq/bombadil",
            "@stryker-mutator/core", "@stryker-mutator/tap-runner", "@types/node"]) {
            const entry = lock["node_modules/" + name];
            console.log(name + " " + (entry ? entry.version : "missing"));
        }'
}

before=$(versions)

npm install --save-dev @playwright/test@latest @antithesishq/bombadil@latest \
    @stryker-mutator/core@latest @stryker-mutator/tap-runner@latest "@types/node@$node_major"
npm install --save playwright@latest
npx playwright install

after=$(versions)

echo
echo "Test tools (before -> after):"
echo "$before" | while read -r name old; do
    new=$(echo "$after" | awk -v n="$name" '$1 == n { print $2 }')
    if [ "$old" = "$new" ]; then
        echo "  $name $new (unchanged)"
    else
        echo "  $name $old -> $new"
    fi
done

# Node: the newest release of the major in .nvmrc.
local_node=$(node -v)
newest_node=$(node -e '
    const major = process.argv[1];
    fetch("https://nodejs.org/dist/index.json")
        .then(response => response.json())
        .then(releases => {
            const newest = releases.find(release => release.version.startsWith("v" + major + "."));
            console.log(newest ? newest.version : "");
        })
        .catch(() => console.log(""));' "$node_major")

if [ -z "$newest_node" ]; then
    echo "  node $local_node (could not read the newest v$node_major from nodejs.org)"
elif [ "$local_node" = "$newest_node" ]; then
    echo "  node $local_node (newest v$node_major)"
else
    echo "  node $local_node, newest is $newest_node: update Node yourself, for example with: nvm install $node_major"
fi
