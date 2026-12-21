// Unit tests for the code map's extractor (tools/code-map/extract.mjs, npm run code-map), on the tiny site in
// unit/code-map-fixture/, and once on site/scripts/ itself, so it keeps working as the code changes:
// npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {dirname, join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {extract} from '../tools/code-map/extract.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = await extract({root: join(here, 'code-map-fixture')});
const node = (id) => fixture.nodes.find((n) => n.id === id);
const edge = (from, to, kind) => fixture.edges.find((e) => e.from === from && e.to === to && e.kind === kind);

test('modules: our own scripts, without third-party/', () => {
    assert.deepEqual(fixture.modules.map((m) => m.file).sort(), ['core/count.js', 'core/twice.js', 'editor/main.js',
        'infra/direct-calls.js', 'infra/protocol.js', 'workspace/main.js']);
    assert.equal(fixture.modules.find((m) => m.file === 'editor/main.js').page, 'editor');
    assert.equal(fixture.modules.find((m) => m.file === 'workspace/main.js').page, 'workspace');
    assert.equal(fixture.modules.find((m) => m.file === 'infra/protocol.js').page, 'both');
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

test('a relative root gives the same map as an absolute one', async () => {
    const relativeRoot = relative(process.cwd(), join(here, 'code-map-fixture'));
    assert.ok(!relativeRoot.startsWith('/'));
    const withoutTime = ({generatedAt, ...map}) => map;
    assert.deepEqual(withoutTime(await extract({root: relativeRoot})), withoutTime(fixture));
});

test('site/scripts/: every message type has a sender and a handler, every direct call a target', async () => {
    const site = await extract({root: join(here, '..', 'site', 'scripts')});
    const messageTypes = new Set(site.edges.filter((e) => e.kind === 'message').flatMap((e) => e.sites.map((s) => s.type)));
    assert.deepEqual([...messageTypes].sort(), [...site.messageTypes.toItem, ...site.messageTypes.toWorkspace].sort());
    const directNames = new Set(site.edges.filter((e) => e.kind === 'direct').flatMap((e) => e.sites.map((s) => s.name)));
    assert.deepEqual([...directNames].sort(),
        [...site.directCallNames.itemCalls, ...site.directCallNames.workspaceCalls].sort());
    assert.ok(!site.modules.some((m) => m.file.startsWith('third-party/')));
});
