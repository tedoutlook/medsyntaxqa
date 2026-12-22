// Unit tests for the hosts of the EDITOR (site/scripts/hosts/), without a browser: npm run unit-test.
// Each host gets a fake window, so these show what it does with the page around the EDITOR.

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxStandaloneHost} from '../site/scripts/hosts/standalone-host.js';
import {MedsyntaxWorkspaceHost} from '../site/scripts/hosts/workspace-host.js';
import {MedsyntaxDirectCalls} from '../site/scripts/infra/direct-calls.js';
import {MedsyntaxProtocol} from '../site/scripts/infra/protocol.js';
import {asWindow} from './fakes.js';

const origin = 'http://127.0.0.1:8080';
const interfaceNames = ['linkParams', 'saveLink', 'flushLink', 'replaceStartLink', 'dropPendingLink',
    'onHistoryChange', 'reportEditMode', 'send', 'otherScopeEditIsOpen', 'askBeforeScopeEdit',
    'offerItemCalls', 'startUp', 'setUpItem', 'setUpStandalone'];

/** @import {EditorHost} from '../site/scripts/hosts/standalone-host.js' */
/** @import {ItemCalls, WorkspaceCalls} from '../site/scripts/infra/direct-calls.js' */

/** @typedef {Record<string, Array<() => void>>} Listeners */
/**
 * @typedef {object} FakeElement An element of the fake document
 * @property {string} tag
 * @property {string} [id]
 * @property {string} [href]
 * @property {FakeElement[]} children
 * @property {{add(name: string): void, contains(name: string): boolean}} classList
 * @property {(child: FakeElement) => void} appendChild
 */
/**
 * @typedef {object} FakeHistory
 * @property {Array<{push?: string, replace?: string}>} entries
 * @property {(state: unknown, title: string, url: string) => void} pushState
 * @property {(state: unknown, title: string, url: string) => void} replaceState
 */
/**
 * @typedef {object} FakeWindow
 * @property {Listeners} listeners
 * @property {Map<number, {fn: () => void, delay: number}>} timers
 * @property {number} nextTimer
 * @property {{data: {status: string, type: string, payload: unknown}, targetOrigin: string}[]} posted
 * @property {FakeHistory} history
 * @property {{visibilityState: string, listeners: Listeners, head: FakeElement, body: FakeElement,
 *     getElementById(id: string): FakeElement | null, createElement(tag: string): FakeElement,
 *     addEventListener(type: string, listener: () => void): void}} document
 * @property {{origin: string, pathname: string, search: string, hash: string, readonly href: string}} location
 * @property {(fn: () => void, delay: number) => number} setTimeout
 * @property {(id: number) => void} clearTimeout
 * @property {() => void} runTimers
 * @property {(data: {status: string, type: string, payload: unknown}, targetOrigin: string) => void} postMessage
 * @property {(type: string) => void} fire
 * @property {(url: string) => void} goTo Go to a link, as the browser does: only its location changes
 * @property {(type: string, listener: () => void) => void} addEventListener
 * @property {FakeWindow} parent
 */

/**
 * An element of the fake document
 * @param {string} tag
 * @returns {FakeElement}
 */
function fakeElement(tag) {
    /** @type {Set<string>} */
    const classes = new Set();
    return {tag, children: [], classList: {add: (name) => classes.add(name), contains: (name) => classes.has(name)},
        appendChild(child) { this.children.push(child); }};
}

/**
 * A window with timers you run by hand, a history that records its changes, and a document with listeners
 * @param {{search?: string, hash?: string, pathname?: string, parent?: FakeWindow}} [options]
 * @returns {FakeWindow}
 */
function fakeWindow({search = '', hash = '', pathname = '/index.html', parent} = {}) {
    const listeners = (/** @type {{listeners: Listeners}} */ target) =>
        (/** @type {string} */ type, /** @type {() => void} */ listener) => {
            (target.listeners[type] ||= []).push(listener);
        };
    const head = fakeElement('head');
    const documentParts = {visibilityState: 'visible', listeners: {}, head, body: fakeElement('body'),
        getElementById: (/** @type {string} */ id) => head.children.find((child) => child.id === id) || null,
        createElement: fakeElement};
    const document = {...documentParts, addEventListener: listeners(documentParts)};
    // Built in two steps: history and parent refer to the window itself.
    /** @type {Omit<FakeWindow, 'history' | 'parent' | 'addEventListener'> & Partial<FakeWindow>} */
    const win = {listeners: {}, timers: new Map(), nextTimer: 1, posted: [], document,
        location: {origin, pathname, search, hash, get href() { return origin + this.pathname + this.search + this.hash; }},
        setTimeout(fn, delay) { this.timers.set(this.nextTimer, {fn, delay}); return this.nextTimer++; },
        clearTimeout(id) { this.timers.delete(id); },
        runTimers() {
            const timers = [...this.timers.values()];
            this.timers.clear();
            timers.forEach(({fn}) => fn());
        },
        postMessage(data, targetOrigin) { this.posted.push({data, targetOrigin}); },
        fire(type) { (this.listeners[type] || []).forEach((listener) => listener()); },
        goTo(url) {
            const {pathname, search, hash} = new URL(url, this.location.href);
            Object.assign(this.location, {pathname, search, hash});
        }};
    win.addEventListener = listeners(win);
    win.history = {entries: [],
        pushState(state, title, url) { this.entries.push({push: url}); win.goTo(url); },
        replaceState(state, title, url) { this.entries.push({replace: url}); win.goTo(url); }};
    win.parent = parent || /** @type {FakeWindow} */ (win);
    return /** @type {FakeWindow} */ (win);
}

/**
 * @param {FakeWindow} win
 * @param {string} id
 */
function createItemHost(win, id) {
    return MedsyntaxWorkspaceHost.create(asWindow(win), id, MedsyntaxProtocol, MedsyntaxDirectCalls);
}

/**
 * The calls an item offers itself, as an item: what direct-calls.js returns for an item's window
 * @param {FakeWindow} win
 */
const itemCallsOf = (win) => /** @type {ItemCalls} */ (MedsyntaxDirectCalls.ofItem(asWindow(win)));

/**
 * The calls an item offers itself; its host adds queryString.
 * @param {EditorHost} host
 */
function offerCalls(host) {
    host.offerItemCalls(/** @type {Omit<ItemCalls, 'queryString'>} */ (/** @type {unknown} */ (Object.fromEntries(MedsyntaxDirectCalls.itemCalls
        .filter((name) => name !== 'queryString').map((name) => [name, () => name])))));
}

test('both hosts have the same interface', () => {
    const standalone = MedsyntaxStandaloneHost.create(asWindow(fakeWindow()));
    const item = createItemHost(fakeWindow({parent: fakeWindow()}), '3');
    for (const host of [standalone, item]) {
        assert.deepEqual(Object.keys(host).sort(), [...interfaceNames].sort());
        interfaceNames.forEach((name) => assert.equal(typeof /** @type {Record<string, unknown>} */ (host)[name], 'function', name));
    }
});

test('standalone: the link is written after a pause, after the #, as one history entry', () => {
    const win = fakeWindow({hash: '#query=a'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    host.saveLink(new URLSearchParams('query=ab'));
    host.saveLink(new URLSearchParams('query=abc'));
    assert.deepEqual(win.history.entries, []);
    assert.deepEqual([...win.timers.values()].map(({delay}) => delay), [MedsyntaxStandaloneHost.linkPause]);
    win.runTimers();
    assert.deepEqual(win.history.entries, [{push: '/index.html#query=abc'}]);
});

test('standalone: flushLink writes at once, and only a changed link', () => {
    const win = fakeWindow({hash: '#query=a'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    host.flushLink();
    host.saveLink(new URLSearchParams('query=a'));
    host.flushLink();
    host.saveLink(new URLSearchParams('query=b'));
    host.flushLink();
    assert.deepEqual(win.history.entries, [{push: '/index.html#query=b'}]);
    assert.equal(win.timers.size, 0);
});

test('standalone: the path stays, also under a sub-path or without index.html', () => {
    const win = fakeWindow({pathname: '/medsyntaxqa/'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    host.saveLink(new URLSearchParams('query=x'));
    host.flushLink();
    assert.deepEqual(win.history.entries, [{push: '/medsyntaxqa/#query=x'}]);
});

test('standalone: a refused link is tried again', () => {
    const win = fakeWindow();
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    let refuse = true;
    const pushState = win.history.pushState;
    win.history.pushState = function (/** @type {[unknown, string, string]} */ ...args) {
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
    assert.deepEqual(win.history.entries, [{push: '/index.html#query=x'}]);
});

test('standalone: the start-up link replaces the opened one; a dropped link is never written', () => {
    const win = fakeWindow({hash: '#query=a'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    host.saveLink(new URLSearchParams('query=a&querytitle=t'));
    host.replaceStartLink();
    assert.deepEqual(win.history.entries, [{replace: '/index.html#query=a&querytitle=t'}]);
    host.saveLink(new URLSearchParams('query=b'));
    host.dropPendingLink();
    win.runTimers();
    host.flushLink();
    assert.equal(win.history.entries.length, 1);
});

test('standalone: an older link, with the state in its query string, moves after the # at start-up', () => {
    const win = fakeWindow({search: '?query=a&querytitle=t'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    assert.equal(host.linkParams(null).toString(), 'query=a&querytitle=t');
    // The same state: written all the same, without the query string.
    host.saveLink(host.linkParams(null));
    host.replaceStartLink();
    assert.deepEqual(win.history.entries, [{replace: '/index.html#query=a&querytitle=t'}]);
    assert.equal(win.location.search, '');
    assert.equal(host.linkParams(null).toString(), 'query=a&querytitle=t');
});

test('standalone: the state after the # wins over a query string', () => {
    const win = fakeWindow({search: '?query=old', hash: '#query=new'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    assert.equal(host.linkParams(null).toString(), 'query=new');
    host.saveLink(new URLSearchParams('query=new'));
    host.flushLink();
    // The query string goes, so the state is in one place.
    assert.deepEqual(win.history.entries, [{push: '/index.html#query=new'}]);
});

test('standalone: starts from the last state, writes before the page is left or hidden', () => {
    const win = fakeWindow({hash: '#query=a'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    assert.equal(host.linkParams(null).toString(), 'query=a');
    assert.equal(host.linkParams(new URLSearchParams('query=b')).toString(), 'query=b');
    host.saveLink(new URLSearchParams('query=c'));
    win.fire('pagehide');
    host.saveLink(new URLSearchParams('query=d'));
    win.document.visibilityState = 'hidden';
    win.document.listeners.visibilitychange.forEach((listener) => listener());
    assert.deepEqual(win.history.entries, [{push: '/index.html#query=c'}, {push: '/index.html#query=d'}]);
});

test('standalone: Back, Forward and a link that differs only after the # are each restored once', () => {
    const win = fakeWindow({hash: '#query=a'});
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    let restored = 0;
    host.onHistoryChange(() => restored++);
    // Back: popstate, then hashchange for the same link
    win.goTo('#query=b');
    win.fire('popstate');
    win.fire('hashchange');
    assert.equal(restored, 1);
    // A pasted link that differs only after the #, in a browser that fires only hashchange
    win.goTo('#query=c');
    win.fire('hashchange');
    assert.equal(restored, 2);
    // Back to a link restored before, after a link was written: restored again
    host.saveLink(new URLSearchParams('query=d'));
    host.flushLink();
    win.goTo('#query=b');
    win.fire('popstate');
    win.fire('hashchange');
    assert.equal(restored, 3);
    // A popstate with the same # (no hashchange follows) leaves nothing behind: a later link to it is shown.
    win.fire('popstate');
    assert.equal(restored, 4);
    win.goTo('#query=e');
    win.fire('popstate');
    win.goTo('#query=b');
    win.fire('hashchange');
    assert.equal(restored, 6);
});

test('standalone: Back and Forward, no messages, no other scope edits, only standalone set-up', () => {
    const win = fakeWindow();
    const host = MedsyntaxStandaloneHost.create(asWindow(win));
    let restored = 0;
    host.onHistoryChange(() => restored++);
    win.fire('popstate');
    assert.equal(restored, 1);
    host.reportEditMode(true);
    host.send('moveFocus', 1);
    host.startUp();
    assert.deepEqual(win.posted, []);
    assert.equal(host.otherScopeEditIsOpen(), false);
    /** @type {string[]} */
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
    const {queryString} = itemCallsOf(win);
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
    assert.equal(itemCallsOf(win).queryString(), 'query=x');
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
    /** @type {Window[]} */
    const asked = [];
    const workspace = fakeWindow();
    const win = fakeWindow({parent: workspace});
    const host = createItemHost(win, '1');
    // A page that offers no calls (no WORKSPACE): no other edit.
    assert.equal(host.otherScopeEditIsOpen(), false);
    MedsyntaxDirectCalls.offerWorkspace(asWindow(workspace), /** @type {WorkspaceCalls} */ ({
        otherScopeEditIsOpen: (/** @type {Window} */ item) => item === asWindow(win),
        askBeforeScopeEdit: (/** @type {Window} */ item) => asked.push(item)}));
    assert.equal(host.otherScopeEditIsOpen(), true);
    host.askBeforeScopeEdit();
    assert.deepEqual(asked, [asWindow(win)]);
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
    /** @type {string[]} */
    const ran = [];
    host.setUpItem(() => ran.push('item'));
    host.setUpStandalone(() => ran.push('standalone'));
    assert.deepEqual(ran, ['item']);
});
