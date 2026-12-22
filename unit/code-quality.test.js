// Unit tests for the code-quality metrics (tools/code-quality/metrics.mjs, npm run code-quality, skill
// /.code-quality), on small scripts with values worked out by hand, and once on site/scripts/: npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {limits, measureFolder, measureSource, metricNames, overLimits, summarise} from '../tools/code-quality/metrics.mjs';
import {compare} from '../tools/code-quality/report.mjs';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * @param {string} source
 * @param {string} name
 */
function metricsOf(source, name) {
    const found = measureSource(source).find((f) => f.name === name);
    assert.ok(found, `no function ${name}`);
    const {cognitive, cyclomatic, npath, nesting, exits} = found;
    return {cognitive, cyclomatic, npath, nesting, exits};
}

test('a function without branches', () => {
    assert.deepEqual(metricsOf('function same(a) { return a; }', 'same'),
        {cognitive: 0, cyclomatic: 1, npath: 1, nesting: 0, exits: 1});
});

test("SonarSource's sumOfPrimes: nested loops, an if and a continue to a label", () => {
    const source = `function sumOfPrimes(max) {
        let total = 0;
        OUT: for (let i = 1; i <= max; ++i) {
            for (let j = 2; j < i; ++j) {
                if (i % j === 0) {
                    continue OUT;
                }
            }
            total += i;
        }
        return total;
    }`;
    assert.deepEqual(metricsOf(source, 'sumOfPrimes'),
        {cognitive: 7, cyclomatic: 4, npath: 4, nesting: 3, exits: 1});
});

test("SonarSource's getWords: a switch counts once for cognitive complexity, each case for cyclomatic", () => {
    const source = `function getWords(number) {
        switch (number) {
            case 1: return 'one';
            case 2: return 'a couple';
            default: return 'lots';
        }
    }`;
    assert.deepEqual(metricsOf(source, 'getWords'),
        {cognitive: 1, cyclomatic: 3, npath: 3, nesting: 1, exits: 3});
});

test('else if, else, logical operators, a ternary and a callback', () => {
    const source = `function check(a, b, list) {
        if (a && b) {
            return 1;
        } else if (a || b) {
            list.forEach((x) => { if (x) { log(x); } });
        } else {
            return b ? 2 : 3;
        }
    }`;
    // cognitive: if 1, && 1, else if 1, || 1, the callback's if 1 + 2 levels, else 1, ?: 1 + 1 level.
    // exits: two returns, and the else if can finish normally. A callback's return wouldn't count.
    assert.deepEqual(metricsOf(source, 'check'),
        {cognitive: 10, cyclomatic: 7, npath: 7, nesting: 3, exits: 3});
});

test('a run of the same logical operator counts once for cognitive complexity, each operator for cyclomatic', () => {
    const run = metricsOf('function f(a, b, c) { return a && b && c; }', 'f');
    assert.equal(run.cognitive, 1);
    assert.equal(run.cyclomatic, 3);
    assert.equal(run.npath, 3);
    assert.equal(metricsOf('function f(a, b, c) { return a && b || c; }', 'f').cognitive, 2);
});

test('statements in a row multiply their paths', () => {
    const source = `function f(a, b, c) {
        if (a) { x(); }
        if (b) { x(); } else { y(); }
        while (c) { z(); }
    }`;
    assert.equal(metricsOf(source, 'f').npath, 2 * 2 * 2);
});

test('exits: finishing normally counts only if the end can be reached', () => {
    assert.equal(metricsOf('function f(a) { if (a) { return 1; } else { throw new Error(); } }', 'f').exits, 2);
    assert.equal(metricsOf('function f(a) { if (a) { return 1; } }', 'f').exits, 2);
    assert.equal(metricsOf('function f(a) { try { return a(); } catch (e) { return null; } }', 'f').exits, 2);
    assert.equal(metricsOf('const f = (a) => a + 1;', 'f').exits, 1);
});

test('exits: loops that never finish, and breaks that leave them', () => {
    const exits = (/** @type {string} */ body) => metricsOf(`function f(x) { ${body} }`, 'f').exits;
    // A do-while body runs at least once.
    assert.equal(exits('do { return 1; } while (x);'), 1);
    assert.equal(exits('do { if (x) { break; } return 1; } while (x);'), 2);
    // Endless loops: `true` or a number other than 0, or no condition.
    assert.equal(exits('while (1) {}'), 0);
    assert.equal(exits('for (;;) {}'), 0);
    assert.equal(exits('do {} while (true);'), 0);
    assert.equal(exits('while (0) {}'), 1);
    // A break that belongs to an inner loop or switch doesn't leave the outer loop; one to an outer label does.
    assert.equal(exits('for (;;) { for (;;) { break; } }'), 0);
    assert.equal(exits('for (;;) { switch (x) { case 1: break; } }'), 0);
    assert.equal(exits('for (;;) { inner: for (;;) { break inner; } }'), 0);
    assert.equal(exits('outer: for (;;) { for (;;) { break outer; } }'), 1);
    assert.equal(exits('for (;;) { if (x) { break; } }'), 1);
    // A switch whose every case returns, but one has a loop with its own break.
    assert.equal(exits('switch (x) { case 1: for (;;) { break; } return 1; default: return 2; }'), 2);
    assert.equal(exits('switch (x) { case 1: break; default: return 2; }'), 2);
});

test('names: methods, IIFEs, classes and nested functions; a named inner function counts on its own', () => {
    const source = `
        export const Thing = {
            post(x) { return x; },
            run: () => 1,
        };
        const Box = (() => { function inner() { return 2; } return {inner}; })();
        class Shape { area() { return 0; } }
        function outer(a) { function walk() { if (a) { return 1; } } walk(); }
        if (Box) { Shape; }
    `;
    const functions = measureSource(source);
    assert.deepEqual(functions.map((f) => f.name),
        ['(module)', 'Thing.post', 'Thing.run', 'Box.inner', 'Shape.area', 'outer', 'outer.walk']);
    assert.equal(metricsOf(source, 'outer').cognitive, 0);
    assert.equal(metricsOf(source, 'outer.walk').cognitive, 1);
    assert.equal(metricsOf(source, '(module)').cognitive, 1);
    assert.equal(functions.find((f) => f.name === 'outer')?.line, 8);
});

test('summarise and overLimits', () => {
    const functions = [{cognitive: 1, cyclomatic: 1, npath: 1, nesting: 0, exits: 1},
        {cognitive: limits.cognitive + 1, cyclomatic: 3, npath: 4, nesting: 1, exits: 1},
        {cognitive: 3, cyclomatic: 2, npath: limits.npath + 1, nesting: 2, exits: 2}];
    const summary = summarise(functions);
    assert.equal(summary.cognitive.total, limits.cognitive + 5);
    assert.equal(summary.cognitive.median, 3);
    assert.equal(summary.cognitive.overLimit, 1);
    assert.deepEqual(overLimits(functions).map((f) => f.over), [['cognitive'], ['npath']]);
});

test('compare: changed, new and removed functions, matched by file and name', () => {
    const before = measureSource('function a(x) { return x; }\nfunction b() {}', 'm.js');
    const after = measureSource('\nfunction a(x) { if (x) { return x; } }\nfunction c() {}', 'm.js');
    const changes = compare(before, after);
    assert.deepEqual(changes.changed.map((f) => [f.name, f.cognitive]), [['a', [0, 1]]]);
    assert.deepEqual(changes.added.map((f) => f.name), ['c']);
    assert.deepEqual(changes.removed.map((f) => f.name), ['b']);
});

test('site/scripts: every module measured, without third-party/', () => {
    const functions = measureFolder(join(here, '..', 'site', 'scripts'));
    assert.ok(functions.some((f) => f.file === 'editor/main.js' && f.name === '(module)'));
    assert.ok(!functions.some((f) => f.file.startsWith('third-party/')));
    for (const f of functions) {
        for (const metric of metricNames) {
            assert.ok(Number.isFinite(f[metric]) && f[metric] >= 0, `${f.file} ${f.name} ${metric}`);
        }
    }
});
