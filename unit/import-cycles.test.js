// No import cycles between our own modules in site/scripts/ (not third-party/): no module imports a module that
// imports it back, directly or through others. The cycles that are still there are on allowedCycles below, which
// only shrinks: the test fails on a cycle that isn't on it, and on one that is on it but is gone, so the list is
// shortened in the same commit that removes a cycle. It reads the static imports as text and runs no module.
// npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {dirname, join, posix, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'scripts');

// Each cycle as its modules, sorted. Remove one when its cycle is gone; never add one.
const allowedCycles = [
    ['editor/item-database.js', 'editor/item-references.js'],
    ['editor/item-keyboard.js', 'editor/item.js'],
    ['workspace/unfinished-edit.js', 'workspace/workspace.js'],
];

// The entry modules, one per page: nothing imports them.
const entries = ['editor/main.js', 'workspace/main.js'];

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

function importsOf(source) {
    return [importFrom, importOnly, exportFrom].flatMap((re) => [...source.matchAll(re)].map((m) => m[1]));
}

// A classic script (the WORKSPACE's head scripts) has no import or export at the start of a line.
const isModule = (source) => /^\s*(?:import|export)\b/m.test(source);

const sources = new Map(ourScripts().map((file) => [file, readFileSync(join(scripts, file), 'utf8')]));
const modules = [...sources.keys()].filter((file) => isModule(sources.get(file))).sort();
const graph = new Map(modules.map((file) => [file, importsOf(sources.get(file)).map((path) =>
    posix.normalize(posix.join(posix.dirname(file), path)))]));

// Tarjan's strongly connected components: every group of modules that reach each other is one cycle, and so is
// a module that imports itself.
function cycles() {
    let next = 0;
    const index = new Map(), low = new Map(), stack = [], onStack = new Set(), found = [];
    function visit(file) {
        index.set(file, next); low.set(file, next); next++;
        stack.push(file); onStack.add(file);
        for (const target of graph.get(file) ?? []) {
            if (!index.has(target)) {
                visit(target);
                low.set(file, Math.min(low.get(file), low.get(target)));
            } else if (onStack.has(target)) {
                low.set(file, Math.min(low.get(file), index.get(target)));
            }
        }
        if (low.get(file) !== index.get(file)) return;
        const group = [];
        let member;
        do { member = stack.pop(); onStack.delete(member); group.push(member); } while (member !== file);
        if (group.length > 1 || graph.get(file).includes(file)) found.push(group.sort());
    }
    modules.forEach((file) => index.has(file) || visit(file));
    return found;
}

const asText = (cycle) => cycle.join(' <-> ');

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
    assert.deepEqual(modules.filter((file) => dynamicImport.test(sources.get(file))), []);
});

test('no import cycles but the allowed ones, and every allowed one still exists', () => {
    const found = cycles().map(asText).sort();
    const allowed = allowedCycles.map((cycle) => asText([...cycle].sort())).sort();
    assert.deepEqual(found.filter((cycle) => !allowed.includes(cycle)), [],
        'a new import cycle: connect the modules in main.js instead');
    assert.deepEqual(allowed.filter((cycle) => !found.includes(cycle)), [],
        'an allowed cycle is gone: remove it from allowedCycles');
});
