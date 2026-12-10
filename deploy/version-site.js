// Makes the copy of site/ that is published, with a new name for the scripts folder in every deploy.
//
// GitHub Pages lets browsers cache each file on its own for some minutes. With fixed names, a browser could
// combine new modules with old ones just after a deploy, and then none of them run. In the copy:
// - scripts/ is scripts-<version>/. Modules import each other with relative paths, so they stay together.
// - our stylesheets are loaded with ?v=<version>.
// - the scripts folder of the previous deploy is there too, for pages that are still cached.
// site/ itself is not changed. No dependencies beyond Node itself.
//
// Usage: node deploy/version-site.js <output folder> <version> [<previous site folder> <previous version>]
//        A previous version of "unversioned" keeps the name scripts/ (deploys from before this script).

const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', 'site');
const UNVERSIONED = 'unversioned';

function fail(message) {
    console.error('version-site: ' + message);
    process.exit(1);
}

function scriptsFolder(version) {
    return version === UNVERSIONED ? 'scripts' : 'scripts-' + version;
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
function withVersion(text, version) {
    return text
        .replace(/(["'`](?:\.{1,2}\/)*)scripts\//g, `$1${scriptsFolder(version)}/`)
        .replace(/(["'`](?:\.{1,2}\/)*[\w-]+\.css)(?=["'`])/g, `$1?v=${version}`);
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

// What would break the published site: a missing file, or a path that would not work under a sub-path.
function problems(output) {
    return ownFiles(output).flatMap(file => {
        const name = path.relative(output, file);
        return localReferences(file, fs.readFileSync(file, 'utf8')).flatMap(reference => {
            if (reference.startsWith('/')) return [`${name}: ${reference} is an absolute path`];
            return fs.existsSync(path.resolve(path.dirname(file), reference))
                ? [] : [`${name}: ${reference} does not exist`];
        });
    });
}

const [outputArgument, version, previousSite, previousVersion] = process.argv.slice(2);
if (!outputArgument || !version || Boolean(previousSite) !== Boolean(previousVersion)) {
    fail('usage: node deploy/version-site.js <output folder> <version> [<previous site folder> <previous version>]');
}
for (const name of [version, previousVersion]) {
    if (name && !/^[\w-]+$/.test(name)) fail(`"${name}" can't be used in a folder name`);
}
if (version === UNVERSIONED) fail(`the new version can't be "${UNVERSIONED}"`);

const output = path.resolve(outputArgument);
if (fs.existsSync(output)) fail(`${output} already exists`);

fs.cpSync(SITE, output, {recursive: true});
fs.renameSync(path.join(output, 'scripts'), path.join(output, scriptsFolder(version)));
for (const file of ownFiles(output)) {
    const text = fs.readFileSync(file, 'utf8');
    const versioned = withVersion(text, version);
    if (versioned !== text) fs.writeFileSync(file, versioned);
}

// Checked before the previous scripts are added: no page may need those.
const found = problems(output);
if (found.length) fail('the site is not complete:\n  ' + found.join('\n  '));

if (previousVersion && previousVersion !== version) {
    const folder = path.join(output, scriptsFolder(previousVersion));
    fs.cpSync(path.join(previousSite, 'scripts'), folder, {recursive: true});
    // As they were published, with the ?v= of their own deploy.
    if (previousVersion !== UNVERSIONED) {
        for (const file of ownFiles(folder)) {
            fs.writeFileSync(file, withVersion(fs.readFileSync(file, 'utf8'), previousVersion));
        }
    }
}

console.log(`version-site: ${output} has ${fs.readdirSync(output).filter(name => name.startsWith('scripts')).join(' and ')}`);
