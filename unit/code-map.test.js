// Unit tests for the code map's extractor (tools/code-map/extract.mjs, npm run code-map), on the tiny site in
// unit/code-map-fixture/, and once on site/scripts/ itself, so it keeps working as the code changes:
// npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {dirname, join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {extract} from '../tools/code-map/extract.mjs';
/** @import {Edge, EdgeKind, Module, OwnNode} from '../tools/code-map/extract.mjs' */

const here = dirname(fileURLToPath(import.meta.url));
const fixture = await extract({root: join(here, 'code-map-fixture'),
    testDirs: [join(here, 'code-map-fixture-tests')]});
// The node, edge or module asked for, cast to what the test expects: a missing one fails at its first use.
const node = (/** @type {string} */ id) => /** @type {OwnNode} */ (fixture.nodes.find((n) => n.id === id));
/**
 * @param {string} from
 * @param {string} to
 * @param {EdgeKind} kind
 */
const edge = (from, to, kind) => /** @type {Edge} */ (fixture.edges
    .find((e) => e.from === from && e.to === to && e.kind === kind));
const fixtureModule = (/** @type {string} */ file) => /** @type {Module} */ (fixture.modules
    .find((m) => m.file === file));

test('modules: our own scripts, without third-party/', () => {
    assert.deepEqual(fixture.modules.map((m) => m.file).sort(), ['core/count.js', 'core/twice.js', 'editor/main.js',
        'infra/direct-calls.js', 'infra/protocol.js', 'workspace/main.js']);
    assert.equal(fixtureModule('editor/main.js').page, 'editor');
    assert.equal(fixtureModule('workspace/main.js').page, 'workspace');
    assert.equal(fixtureModule('infra/protocol.js').page, 'both');
});

test('functions: names inside an IIFE, parameters with their types, the return type', () => {
    const count = node('core/count.js::count');
    assert.deepEqual(count.params.map((p) => [p.name, p.type, p.optional]),
        [['text', 'any', false], ['step', 'number', true]]);
    assert.equal(count.returns, 'any');
    assert.equal(count.exported, true);
    assert.ok(node('infra/protocol.js::MedsyntaxProtocol.post'));
    assert.ok(node('editor/main.js::(module)'));
});

test('calls: through imports and exported objects, with the arguments at the call site', () => {
    const call = edge('editor/main.js::showCount', 'core/count.js::count', 'call');
    assert.deepEqual(call.sites.map((s) => s.args), [["'query'", '2']]);
    assert.ok(edge('editor/main.js::showCount', 'infra/protocol.js::MedsyntaxProtocol.post', 'call'));
    assert.ok(edge('workspace/main.js::askItem', 'infra/direct-calls.js::MedsyntaxDirectCalls.ofItem', 'call'));
});

test('a callback counts for the function that registers it, with what starts it', () => {
    const fromHandler = edge('editor/main.js::(module)', 'editor/main.js::showCount', 'call');
    assert.equal(fromHandler.sites[0].via, 'message');
    assert.ok(edge('editor/main.js::(module)', 'editor/main.js::showCount', 'ref'), 'passed to addEventListener');
    assert.ok(node('editor/main.js::showCount').events.includes('click'));
});

test('messages: from the function that names the type to its handler on the other page', () => {
    const ping = edge('editor/main.js::showCount', 'workspace/main.js::(module)', 'message');
    assert.equal(ping.sites[0].type, 'ping');
    const pong = edge('workspace/main.js::onPing', 'editor/main.js::(module)', 'message');
    assert.equal(pong.sites[0].type, 'pong');
});

test('direct calls: from the caller to the function the other page offered', () => {
    const direct = edge('workspace/main.js::askItem', 'editor/main.js::answer', 'direct');
    assert.equal(direct.sites[0].name, 'answer');
});

test('findings: cycles, cross-layer, unused exports, functions nobody calls', () => {
    const {cycles, crossLayer, unusedExports, uncalled} = fixture.findings;
    assert.deepEqual(cycles, [['core/count.js', 'core/twice.js', 'editor/main.js']]);
    assert.ok(crossLayer.some((c) => c.kind === 'import' && c.from === 'core/twice.js' && c.to === 'editor/main.js'));
    assert.ok(crossLayer.some((c) => c.kind === 'call' && c.from === 'core/twice.js::upward'));
    assert.ok(unusedExports.some((u) => u.file === 'core/count.js' && u.name === 'neverImported'));
    assert.ok(unusedExports.some((u) => u.file === 'core/twice.js' && u.name === 'upward'));
    assert.ok(uncalled.some((u) => u.id === 'core/count.js::nobodyCallsMe'));
    assert.ok(!uncalled.some((u) => u.id === 'editor/main.js::answer'), 'offered as a direct call');
});

test('tests: what they read through withModule counts as used, but not as imported', () => {
    const {unusedExports, testOnlyExports, uncalled} = fixture.findings;
    const test = 'code-map-fixture-tests/uses.spec.ts';
    assert.deepEqual(testOnlyExports, [
        {file: 'core/count.js', name: 'onlyTestsCallMe', tests: [test + ':6']},
        {file: 'core/count.js', name: 'onlyTestsRead', tests: [test + ':7']},
    ]);
    assert.ok(!unusedExports.some((u) => u.name.startsWith('onlyTests')));
    assert.ok(unusedExports.some((u) => u.name === 'neverImported'), 'no test reads it');
    assert.ok(!uncalled.some((u) => u.id === 'core/count.js::onlyTestsCallMe'));
    assert.ok(uncalled.some((u) => u.id === 'core/count.js::nobodyCallsMe'));
    assert.deepEqual(fixture.testUses.map((u) => [u.file, u.names, u.line]),
        [['core/count.js', ['onlyTestsCallMe'], 6], ['core/count.js', ['onlyTestsRead', 'count'], 7]]);
});

test('a relative root gives the same map as an absolute one', async () => {
    const relativeRoot = relative(process.cwd(), join(here, 'code-map-fixture'));
    assert.ok(!relativeRoot.startsWith('/'));
    const withoutTime = (/** @type {typeof fixture} */ {generatedAt, ...map}) => map;
    const relativeTests = relative(process.cwd(), join(here, 'code-map-fixture-tests'));
    assert.deepEqual(withoutTime(await extract({root: relativeRoot, testDirs: [relativeTests]})), withoutTime(fixture));
});

const site = await extract({root: join(here, '..', 'site', 'scripts'), testDirs: [join(here, '..', 'playwright')]});

test('site/scripts/: every message type has a sender and a handler, every direct call a target', () => {
    const messageTypes = new Set(site.edges.filter((e) => e.kind === 'message').flatMap((e) => e.sites.map((s) => s.type)));
    assert.deepEqual([...messageTypes].sort(), [...site.messageTypes.toItem, ...site.messageTypes.toWorkspace].sort());
    const directNames = new Set(site.edges.filter((e) => e.kind === 'direct').flatMap((e) => e.sites.map((s) => s.name)));
    assert.deepEqual([...directNames].sort(),
        [...site.directCallNames.itemCalls, ...site.directCallNames.workspaceCalls].sort());
    assert.ok(!site.modules.some((m) => m.file.startsWith('third-party/')));
    // What the Playwright tests read through withModule exists: the module, and each name as an export of it
    assert.ok(site.testUses.length > 0);
    const exported = (/** @type {string} */ file, /** @type {string} */ name) => site.nodes
        .some((n) => n.kind !== 'leaf' && n.module === file && n.name === name && n.exported)
        || site.imports.some((i) => i.to === file && i.names.includes(name))
        || site.findings.testOnlyExports.some((u) => u.file === file && u.name === name);
    for (const use of site.testUses) {
        assert.ok(site.modules.some((m) => m.file === use.file), `${use.test}:${use.line} reads ${use.file}`);
        for (const name of use.names) {
            assert.ok(exported(use.file, name), `${use.test}:${use.line} reads ${name} of ${use.file}`);
        }
    }
});

// The JSDoc types let the compiler follow calls through a parameter or an object (a call through a typedef goes to
// the functions that implement it), so the code map guesses less: 31 guessed edges before the types, 9 after, and
// one more since for the scope editor's option asChecked (each option it gets is one). A new guess usually means a value
// without a type.
const mostGuessed = 10;

test(`site/scripts/: a call through a typedef goes to each implementation; at most ${mostGuessed} guessed edges`, () => {
    const calls = (/** @type {string} */ from, /** @type {string} */ to) => site.edges
        .some((e) => e.from === from && e.to === to && e.kind === 'call');
    // editorHost is an EditorHost: one of the two hosts
    for (const host of ['standalone-host.js::MedsyntaxStandaloneHost', 'workspace-host.js::MedsyntaxWorkspaceHost']) {
        assert.ok(calls('editor/editor.js::setEditMode', `hosts/${host}.create.reportEditMode`), host);
    }
    const guessed = site.edges.filter((e) => e.kind === 'guess');
    assert.ok(guessed.length <= mostGuessed, `${guessed.length} guessed edges:\n`
        + guessed.map((e) => `${e.from} -> ${e.to}`).join('\n'));
});
