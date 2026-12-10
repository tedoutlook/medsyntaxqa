// Makes a copy of site/ in which everything a page loads has the version (the commit) in its name.
//
// GitHub Pages lets browsers cache each file on its own for some minutes, and a tab can stay open for days. With
// fixed names, a browser could combine files of two deploys. In the copy:
// - scripts/ is scripts-<version>/. Modules import each other with relative paths, so they stay together.
// - our stylesheets are <name>-<version>.css.
// - the EDITOR is there twice: as index.html, and as index-<version>.html, which the WORKSPACE of this version loads
//   in its items. So a WORKSPACE and its items are always of the same version.
// The addresses of the pages stay the same. site/ itself is not changed. No dependencies beyond Node itself.
//
// build.sh runs this for the new version, and for earlier ones with their own version of this file. It keeps the files
// of earlier versions with -<version> in their name, so give every versioned file such a name.
//
// Usage: node deploy/version-site.js <output folder> <version>

const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', 'site');

function fail(message) {
    console.error('version-site: ' + message);
    process.exit(1);
}

// The HTML, CSS and JS files in a folder that are ours: not those in third-party/.
function ownFiles(folder) {
    return fs.readdirSync(folder, {withFileTypes: true}).flatMap(entry => {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) return entry.name === 'third-party' ? [] : ownFiles(file);
        return /\.(html|css|js)$/.test(entry.name) ? [file] : [];
    });
}

// Only quoted paths (attributes, url("…") and strings), so comments and links to other sites stay as they are.
// Of the links to index.html only that of an item (?ws=).
function withVersion(text, version) {
    return text
        .replace(/(["'`](?:\.{1,2}\/)*)scripts\//g, `$1scripts-${version}/`)
        .replace(/(["'`](?:\.{1,2}\/)*[\w-]+)\.css(?=["'`])/g, `$1-${version}.css`)
        .replace(/(["'`](?:\.{1,2}\/)*index)\.html(?=\?ws=)/g, `$1-${version}.html`);
}

// The local files that a file loads: href, src and url("…") in HTML and CSS, imports in modules.
function localReferences(file, text) {
    const pattern = file.endsWith('.js')
        ? /^\s*(?:import\s*|(?:import|export)\b[^'"`;]*?\bfrom\s*)["']([^"']+)["']/gm
        : /(?:\b(?:href|src)=|url\()\s*["']?([^"')\s>]+)/g;
    return [...text.matchAll(pattern)]
        .map(match => match[1])
        .filter(reference => !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference))
        .map(reference => reference.replace(/[?#].*$/, ''));
}

// What would break the published site: a missing file, a path that would not work under a sub-path, or items that
// don't load the EDITOR of their own version.
function problems(output, version) {
    const files = ownFiles(output).map(file => ({file, text: fs.readFileSync(file, 'utf8')}));
    const found = files.flatMap(({file, text}) => localReferences(file, text).flatMap(reference => {
        const name = path.relative(output, file);
        if (reference.startsWith('/')) return [`${name}: ${reference} is an absolute path`];
        return fs.existsSync(path.resolve(path.dirname(file), reference))
            ? [] : [`${name}: ${reference} does not exist`];
    }));
    if (!files.some(({file, text}) => file.endsWith('.js') && text.includes(`'../index-${version}.html?ws='`))) {
        found.push(`no script loads items from '../index-${version}.html?ws='`);
    }
    return found;
}

const [outputArgument, version] = process.argv.slice(2);
if (!outputArgument || !version) fail('usage: node deploy/version-site.js <output folder> <version>');
if (!/^\w+$/.test(version)) fail(`"${version}" can't be used in a file name`);

const output = path.resolve(outputArgument);
if (fs.existsSync(output)) fail(`${output} already exists`);

fs.cpSync(SITE, output, {recursive: true});
fs.renameSync(path.join(output, 'scripts'), path.join(output, 'scripts-' + version));
for (const file of ownFiles(output)) {
    const text = fs.readFileSync(file, 'utf8');
    const versioned = withVersion(text, version);
    if (versioned !== text) fs.writeFileSync(file, versioned);
    if (file.endsWith('.css')) fs.renameSync(file, file.replace(/\.css$/, `-${version}.css`));
}
fs.copyFileSync(path.join(output, 'index.html'), path.join(output, `index-${version}.html`));

const found = problems(output, version);
if (found.length) fail('the site is not complete:\n  ' + found.join('\n  '));
