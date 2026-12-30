// No import cycles between our own modules in site/scripts/ (not third-party/): no module imports a module that
// imports it back, directly or through others. When a lower module needs something to happen above it, its setUp…
// function takes it as a parameter and main.js passes it in. Nor do our modules call each other through events of
// their own: the only one is medsyntax:theme, which the WORKSPACE's classic head script color-mode.js sends. It reads
// the sources as text and runs no module. npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {dirname, join, posix, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'scripts');

// The entry modules, one per page: nothing imports them.
const entries = ['editor/main.js', 'privacy/main.js', 'workspace/main.js'];

/**
 * @param {string} [dir]
 * @returns {string[]}
 */
function ourScripts(dir = scripts) {
    return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === 'third-party' && dir === scripts ? [] : ourScripts(path);
        return entry.name.endsWith('.js') ? [relative(scripts, path).split('\\').join('/')] : [];
    });
}

// The paths of a module's static imports: `import … from '…'` (also over several lines), `import '…'` and
// `export … from '…'`, each at the start of a line.
const importFrom = /^\s*import\s+[\w$*{},\s]+?\s+from\s*['"]([^'"]+)['"]/gm;
const importOnly = /^\s*import\s*['"]([^'"]+)['"]/gm;
const exportFrom = /^\s*export\s*(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/gm;
const dynamicImport = /\bimport\s*\(/;

/** @param {string} source */
function importsOf(source) {
    return [importFrom, importOnly, exportFrom].flatMap((re) => [...source.matchAll(re)].map((m) => m[1]));
}

// A classic script (the WORKSPACE's head scripts) has no import or export at the start of a line.
const isModule = (/** @type {string} */ source) => /^\s*(?:import|export)\b/m.test(source);

const sources = new Map(ourScripts().map((file) => [file, readFileSync(join(scripts, file), 'utf8')]));
const sourceOf = (/** @type {string} */ file) => /** @type {string} */ (sources.get(file));
const modules = [...sources.keys()].filter((file) => isModule(sourceOf(file))).sort();
const graph = new Map(modules.map((file) => [file, importsOf(sourceOf(file)).map((path) =>
    posix.normalize(posix.join(posix.dirname(file), path)))]));

// Tarjan's strongly connected components: every group of modules that reach each other is one cycle, and so is
// a module that imports itself.
function cycles() {
    let next = 0;
    /** @type {Map<string, number>} */
    const index = new Map(), low = new Map();
    /** @type {string[]} */
    const stack = [];
    /** @type {Set<string>} */
    const onStack = new Set();
    /** @type {string[][]} */
    const found = [];
    const lowOf = (/** @type {string} */ file) => /** @type {number} */ (low.get(file));
    /** @param {string} file */
    function visit(file) {
        index.set(file, next); low.set(file, next); next++;
        stack.push(file); onStack.add(file);
        for (const target of graph.get(file) ?? []) {
            if (!index.has(target)) {
                visit(target);
                low.set(file, Math.min(lowOf(file), lowOf(target)));
            } else if (onStack.has(target)) {
                low.set(file, Math.min(lowOf(file), /** @type {number} */ (index.get(target))));
            }
        }
        if (low.get(file) !== index.get(file)) return;
        /** @type {string[]} */
        const group = [];
        let member;
        // The stack holds file, so it is never empty here.
        do {
            member = /** @type {string} */ (stack.pop()); onStack.delete(member); group.push(member);
        } while (member !== file);
        if (group.length > 1 || graph.get(file)?.includes(file)) found.push(group.sort());
    }
    modules.forEach((file) => index.has(file) || visit(file));
    return found;
}

const asText = (/** @type {string[]} */ cycle) => cycle.join(' <-> ');

test('reads the imports: every module but the entries is imported, and every import is one of our modules', () => {
    assert.ok(modules.length > 30, `only ${modules.length} modules found in ${scripts}`);
    for (const [file, targets] of graph) {
        for (const target of targets) {
            assert.ok(sources.has(target) && existsSync(join(scripts, target)),
                `${file} imports ${target}, which isn't one of our modules`);
            assert.ok(modules.includes(target), `${file} imports ${target}, which looks like a classic script`);
        }
    }
    const imported = new Set([...graph.values()].flat());
    const notImported = modules.filter((file) => !imported.has(file) && !entries.includes(file));
    assert.deepEqual(notImported, [], 'modules nobody imports: an import this test missed, or a new entry');
    assert.deepEqual(entries.filter((file) => imported.has(file)), [], 'an entry module is imported');
});

test('no dynamic import()', () => {
    assert.deepEqual(modules.filter((file) => dynamicImport.test(sourceOf(file))), []);
});

test('no import cycles', () => {
    assert.deepEqual(cycles().map(asText), [], 'an import cycle: connect the modules in main.js instead');
});

// The WORKSPACE's colour dropdown tells its page about a new theme (medsyntax:theme): a classic script can't import.
const eventSenders = ['workspace/color-mode.js'];

test('no events of our own, but the theme of the WORKSPACE\'s classic colour script', () => {
    const senders = [...sources.keys()].filter((file) => /\bnew\s+CustomEvent\s*\(/.test(sourceOf(file))).sort();
    assert.deepEqual(senders, eventSenders, 'a module sends an event of its own: pass a function in main.js instead');
});
