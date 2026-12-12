// Unit tests for the hosts of the EDITOR (site/scripts/hosts/), without a browser: npm run unit-test.
// Each host gets a fake window, so these show what it does with the page around the EDITOR.

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxStandaloneHost} from '../site/scripts/hosts/standalone-host.js';
import {MedsyntaxWorkspaceHost} from '../site/scripts/hosts/workspace-host.js';
import {MedsyntaxDirectCalls} from '../site/scripts/infra/direct-calls.js';
import {MedsyntaxProtocol} from '../site/scripts/infra/protocol.js';

const origin = 'http://127.0.0.1:8080';
const interfaceNames = ['linkParams', 'saveLink', 'flushLink', 'replaceStartLink', 'dropPendingLink',
    'onHistoryChange', 'reportEditMode', 'send', 'otherScopeEditIsOpen', 'askBeforeScopeEdit',
    'offerItemCalls', 'startUp', 'setUpItem', 'setUpStandalone'];

// An element of the fake document
function fakeElement(tag) {
    const classes = new Set();
    return {tag, children: [], classList: {add: (name) => classes.add(name), contains: (name) => classes.has(name)},
        appendChild(child) { this.children.push(child); }};
}

// A window with timers you run by hand, a history that records its changes, and a document with listeners
function fakeWindow({search = '', hash = '', parent} = {}) {
    const listeners = (target) => (type, listener) => (target.listeners[type] ||= []).push(listener);
    const head = fakeElement('head');
    const document = {visibilityState: 'visible', listeners: {}, head, body: fakeElement('body'),
        getElementById: (id) => head.children.find((child) => child.id === id) || null,
        createElement: fakeElement};
    document.addEventListener = listeners(document);
    const win = {listeners: {}, timers: new Map(), nextTimer: 1, posted: [], history: [], document,
        location: {origin, search, hash},
        setTimeout(fn, delay) { this.timers.set(this.nextTimer, {fn, delay}); return this.nextTimer++; },
        clearTimeout(id) { this.timers.delete(id); },
        runTimers() {
            const timers = [...this.timers.values()];
            this.timers.clear();
            timers.forEach(({fn}) => fn());
        },
        postMessage(data, targetOrigin) { this.posted.push({data, targetOrigin}); },
        fire(type) { (this.listeners[type] || []).forEach((listener) => listener()); }};
    win.addEventListener = listeners(win);
    win.history = {entries: [],
        pushState(state, title, url) { this.entries.push({push: url}); win.location.search = url; },
        replaceState(state, title, url) { this.entries.push({replace: url}); win.location.search = url; }};
    win.parent = parent || win;
    return win;
}

function createItemHost(win, id) {
    return MedsyntaxWorkspaceHost.create(win, id, MedsyntaxProtocol, MedsyntaxDirectCalls);
}

// The calls an item offers itself; its host adds queryString.
function offerCalls(host) {
    host.offerItemCalls(Object.fromEntries(MedsyntaxDirectCalls.itemCalls
        .filter((name) => name !== 'queryString').map((name) => [name, () => name])));
}

test('both hosts have the same interface', () => {
    const standalone = MedsyntaxStandaloneHost.create(fakeWindow());
    const item = createItemHost(fakeWindow({parent: fakeWindow()}), '3');
    for (const host of [standalone, item]) {
        assert.deepEqual(Object.keys(host).sort(), [...interfaceNames].sort());
        interfaceNames.forEach((name) => assert.equal(typeof host[name], 'function', name));
    }
});

test('standalone: the link is written after a pause, as one history entry', () => {
    const win = fakeWindow({search: '?query=a'});
    const host = MedsyntaxStandaloneHost.create(win);
    host.saveLink(new URLSearchParams('query=ab'));
    host.saveLink(new URLSearchParams('query=abc'));
    assert.deepEqual(win.history.entries, []);
    assert.deepEqual([...win.timers.values()].map(({delay}) => delay), [MedsyntaxStandaloneHost.linkPause]);
    win.runTimers();
    assert.deepEqual(win.history.entries, [{push: '?query=abc'}]);
});

test('standalone: flushLink writes at once, and only a changed link', () => {
    const win = fakeWindow({search: '?query=a'});
    const host = MedsyntaxStandaloneHost.create(win);
    host.flushLink();
    host.saveLink(new URLSearchParams('query=a'));
    host.flushLink();
    host.saveLink(new URLSearchParams('query=b'));
    host.flushLink();
    assert.deepEqual(win.history.entries, [{push: '?query=b'}]);
    assert.equal(win.timers.size, 0);
});

test('standalone: a refused link is tried again', () => {
    const win = fakeWindow();
    const host = MedsyntaxStandaloneHost.create(win);
    let refuse = true;
    const pushState = win.history.pushState;
    win.history.pushState = function (...args) {
        if (refuse) {
            throw new Error('SecurityError');
        }
        pushState.apply(this, args);
    };
    host.saveLink(new URLSearchParams('query=x'));
    host.flushLink();
    assert.deepEqual([...win.timers.values()].map(({delay}) => delay), [1000]);
    refuse = false;
    win.runTimers();
    assert.deepEqual(win.history.entries, [{push: '?query=x'}]);
});

test('standalone: the start-up link replaces the opened one; a dropped link is never written', () => {
    const win = fakeWindow({search: '?query=a'});
    const host = MedsyntaxStandaloneHost.create(win);
    host.saveLink(new URLSearchParams('query=a&querytitle=t'));
    host.replaceStartLink();
    assert.deepEqual(win.history.entries, [{replace: '?query=a&querytitle=t'}]);
    host.saveLink(new URLSearchParams('query=b'));
    host.dropPendingLink();
    win.runTimers();
    host.flushLink();
    assert.equal(win.history.entries.length, 1);
});

test('standalone: starts from the last state, writes before the page is left or hidden', () => {
    const win = fakeWindow({search: '?query=a'});
    const host = MedsyntaxStandaloneHost.create(win);
    assert.equal(host.linkParams(null).toString(), 'query=a');
    assert.equal(host.linkParams(new URLSearchParams('query=b')).toString(), 'query=b');
    host.saveLink(new URLSearchParams('query=c'));
    win.fire('pagehide');
    host.saveLink(new URLSearchParams('query=d'));
    win.document.visibilityState = 'hidden';
    win.document.listeners.visibilitychange.forEach((listener) => listener());
    assert.deepEqual(win.history.entries, [{push: '?query=c'}, {push: '?query=d'}]);
});

test('standalone: Back and Forward, no messages, no other scope edits, only standalone set-up', () => {
    const win = fakeWindow();
    const host = MedsyntaxStandaloneHost.create(win);
    let restored = 0;
    host.onHistoryChange(() => restored++);
    win.fire('popstate');
    assert.equal(restored, 1);
    host.reportEditMode(true);
    host.send('moveFocus', 1);
    host.startUp();
    assert.deepEqual(win.posted, []);
    assert.equal(host.otherScopeEditIsOpen(), false);
    const ran = [];
    host.setUpItem(() => ran.push('item'));
    host.setUpStandalone(() => ran.push('standalone'));
    assert.deepEqual(ran, ['standalone']);
});

test('item: it starts from the state after the # of its address, or else from its query string', () => {
    const workspace = fakeWindow();
    const opened = createItemHost(fakeWindow({search: '?ws=7', hash: '#querytitle=t&query=a', parent: workspace}), '7');
    assert.equal(opened.linkParams(null).toString(), 'querytitle=t&query=a');
    const older = createItemHost(fakeWindow({search: '?ws=7&query=a', parent: workspace}), '7');
    assert.equal(older.linkParams(null).toString(), 'ws=7&query=a');
});

test('item: the state goes to the WORKSPACE at once, without ws, and only replaces the link', () => {
    const workspace = fakeWindow();
    const win = fakeWindow({search: '?ws=7&query=a', parent: workspace});
    const host = createItemHost(win, '7');
    offerCalls(host);
    const {queryString} = MedsyntaxDirectCalls.ofItem(win);
    assert.equal(queryString(), null); // nothing saved yet
    const params = host.linkParams(new URLSearchParams('query=ignored'));
    assert.equal(params.toString(), 'ws=7&query=a');
    params.set('query', 'b');
    host.saveLink(params);
    assert.equal(queryString(), 'query=b');
    // Its state after the #: the server never gets it.
    assert.deepEqual(win.history.entries, [{replace: '?ws=7#query=b'}]);
    assert.deepEqual(workspace.posted, [{targetOrigin: origin,
        data: {status: 'success', type: 'updateUrl', payload: '7%index%query=b'}}]);
    // From now on it starts from its own newest state, also if the link is behind.
    win.location.search = '?ws=7&query=old';
    assert.equal(host.linkParams(null).toString(), 'query=b');
    // Nothing waits, and Back and Forward are the WORKSPACE's.
    let restored = 0;
    host.onHistoryChange(() => restored++);
    win.fire('popstate');
    host.flushLink();
    host.replaceStartLink();
    assert.equal(restored, 0);
    assert.equal(win.history.entries.length, 1);
    assert.equal(win.timers.size, 0);
});

test('item: a refused link change keeps the state for the WORKSPACE', () => {
    const workspace = fakeWindow();
    const win = fakeWindow({parent: workspace});
    win.history.replaceState = () => { throw new Error('SecurityError'); };
    const host = createItemHost(win, '2');
    host.saveLink(new URLSearchParams('query=x'));
    offerCalls(host); // also what was saved before the item was ready
    assert.equal(MedsyntaxDirectCalls.ofItem(win).queryString(), 'query=x');
    assert.equal(workspace.posted.length, 1);
});

test('item: messages, and opened outside the WORKSPACE only its link to itself', () => {
    const workspace = fakeWindow();
    const host = createItemHost(fakeWindow({parent: workspace}), '1');
    host.reportEditMode(true);
    host.send('moveFocus', -1);
    assert.deepEqual(workspace.posted.map(({data}) => [data.type, data.payload]),
        [['setEditMode', true], ['moveFocus', -1]]);

    const alone = fakeWindow();
    const aloneHost = createItemHost(alone, '1');
    aloneHost.send('moveFocus', 1);
    aloneHost.saveLink(new URLSearchParams('query=a'));
    aloneHost.reportEditMode(false);
    assert.deepEqual(alone.posted.map(({data}) => data.type), ['updateUrl', 'setEditMode']);
});

test('item: asks the WORKSPACE about other scope edits', () => {
    const asked = [];
    const workspace = fakeWindow();
    const win = fakeWindow({parent: workspace});
    const host = createItemHost(win, '1');
    // A page that offers no calls (no WORKSPACE): no other edit.
    assert.equal(host.otherScopeEditIsOpen(), false);
    MedsyntaxDirectCalls.offerWorkspace(workspace, {otherScopeEditIsOpen: (item) => item === win,
        askBeforeScopeEdit: (item) => asked.push(item)});
    assert.equal(host.otherScopeEditIsOpen(), true);
    host.askBeforeScopeEdit();
    assert.deepEqual(asked, [win]);
    // Opened outside the WORKSPACE: never.
    const alone = fakeWindow();
    assert.equal(createItemHost(alone, '1').otherScopeEditIsOpen(), false);
});

test('item: start-up adds the look of an item once, and reports no scope edit', () => {
    const workspace = fakeWindow();
    const win = fakeWindow({parent: workspace});
    const host = createItemHost(win, '1');
    host.startUp();
    host.startUp();
    assert.ok(win.document.body.classList.contains('ws-iframe-body'));
    assert.deepEqual(win.document.head.children.map(({id, href}) => [id, href]), [['iframeCss', './iframe.css']]);
    assert.deepEqual(workspace.posted.map(({data}) => [data.type, data.payload]),
        [['setEditMode', false], ['setEditMode', false]]);
    const ran = [];
    host.setUpItem(() => ran.push('item'));
    host.setUpStandalone(() => ran.push('standalone'));
    assert.deepEqual(ran, ['item']);
});
