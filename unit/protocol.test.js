// Unit tests for the messages between the WORKSPACE and its items (site/scripts/infra/protocol.js), without a
// browser: npm run unit-test

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {MedsyntaxProtocol} from '../site/scripts/infra/protocol.js';
const {toWorkspace, toItem, message, post, updateUrlPayload, parseUpdateUrlPayload, isMessage,
    onWorkspaceMessage} = MedsyntaxProtocol;
import {asWindow} from './fakes.js';

/** @import {ToItemType, ToWorkspaceType, MessageType} from '../site/scripts/infra/protocol.js' */

const origin = 'http://127.0.0.1:8080';

/**
 * @typedef {object} FakeParts
 * @property {{data: unknown, targetOrigin: string}[]} posted
 * @property {{type: string, listener: (event: object) => void}[]} listeners
 */
/** @typedef {Window & typeof globalThis & FakeParts} FakeWindow */

/**
 * A window that records what is posted to it and the listeners added to it
 * @param {FakeWindow} [parent]
 * @returns {FakeWindow}
 */
function fakeWindow(parent) {
    /**
     * @type {FakeParts & {location: {origin: string}, parent?: FakeWindow,
     *     postMessage(data: unknown, targetOrigin: string): void,
     *     addEventListener(type: string, listener: (event: object) => void): void}}
     */
    const parts = {location: {origin}, posted: [], listeners: [],
        postMessage(/** @type {unknown} */ data, /** @type {string} */ targetOrigin) {
            this.posted.push({data, targetOrigin});
        },
        addEventListener(/** @type {string} */ type, /** @type {(event: object) => void} */ listener) {
            this.listeners.push({type, listener});
        }};
    const win = Object.assign(asWindow(parts), parts);
    parts.parent = parent || win;
    return win;
}

/**
 * A message event as a message event: only what isMessage reads
 * @param {object} event
 */
const asEvent = (event) => /** @type {MessageEvent} */ (event);

test('the message types of each direction', () => {
    assert.deepEqual(Object.keys(toWorkspace), ['updateUrl', 'setEditMode', 'moveFocus', 'centerItem',
        'selectNumber', 'focusTitle', 'queryBoxLeft', 'pointerState', 'itemResized']);
    assert.deepEqual(Object.keys(toItem), ['focusItem', 'itemState', 'references', 'setTitle', 'hideQueryBox',
        'editQuery', 'clearQuery']);
    assert.ok(Object.isFrozen(toWorkspace) && Object.isFrozen(toItem));
});

test('message: the format both pages use', () => {
    assert.deepEqual(message('setEditMode', true), {status: 'success', type: 'setEditMode', payload: true});
    assert.throws(() => message(/** @type {MessageType} */ ('setEditmode'), true), /Unknown message type: setEditmode/);
});

test('post: to our own origin only', (t) => {
    const target = fakeWindow();
    post(target, origin, 'focusItem', null);
    assert.deepEqual(target.posted, [{data: {status: 'success', type: 'focusItem', payload: null},
        targetOrigin: origin}]);
    // An unknown type is logged and not sent: the code that sends it keeps running.
    /** @type {string[]} */
    const errors = [];
    t.mock.method(console, 'error', (/** @type {string} */ text) => errors.push(text));
    assert.equal(post(target, origin, /** @type {MessageType} */ ('nothing'), null), false);
    assert.equal(target.posted.length, 1);
    assert.deepEqual(errors, ['Unknown message type, not sent: nothing']);
});

test('updateUrl payload: <id>%index%<query string>, and back', () => {
    const queryString = 'query=abc&querytitle=Q';
    assert.equal(updateUrlPayload(3, queryString), '3%index%query=abc&querytitle=Q');
    assert.deepEqual(parseUpdateUrlPayload(updateUrlPayload(3, queryString)), {id: '3', queryString});
    // Only the first separator counts
    assert.deepEqual(parseUpdateUrlPayload('3%index%a%index%b'), {id: '3', queryString: 'a%index%b'});
    assert.deepEqual(parseUpdateUrlPayload('3'), {id: '3', queryString: ''});
});

test('isMessage: only ours, from the right window and origin', () => {
    const workspace = fakeWindow();
    const item = fakeWindow(workspace);
    const event = (/** @type {unknown} */ data, source = workspace, from = origin) =>
        asEvent({data, source, origin: from});
    assert.equal(isMessage(event(message('focusItem', null)), item, workspace, toItem), true);
    assert.equal(isMessage(event(message('focusItem', null), item), item, workspace, toItem), false);
    assert.equal(isMessage(event(message('focusItem', null), workspace, 'https://example.org'), item, workspace,
        toItem), false);
    // the other direction
    assert.equal(isMessage(event(message('setEditMode', true)), item, workspace, toItem), false);
    // iframe-resizer's messages are strings
    assert.equal(isMessage(event('[iFrameSizer]message'), item, workspace, toItem), false);
    assert.equal(isMessage(event(null), item, workspace, toItem), false);
});

test('onWorkspaceMessage: calls the handler with the payload of its type only', () => {
    const workspace = fakeWindow();
    const item = fakeWindow(workspace);
    /** @type {string[]} */
    const received = [];
    onWorkspaceMessage(item, 'setTitle', (payload) => received.push(payload));
    const [{type, listener}] = item.listeners;
    assert.equal(type, 'message');
    listener({data: message('setTitle', 'Title'), source: workspace, origin});
    listener({data: message('focusItem', null), source: workspace, origin});
    listener({data: message('setTitle', 'Other'), source: item, origin});
    assert.deepEqual(received, ['Title']);
    assert.throws(() => onWorkspaceMessage(item, /** @type {ToItemType} */ ('setEditMode'), () => {}),
        /Unknown message type/);
});

// Every type the pages send, listen for or handle, written in the sources, is in the protocol: a typo fails here,
// not in the browser.
test('the types in the sources are known', () => {
    const scripts = path.join(import.meta.dirname, '../site/scripts');
    const files = fs.readdirSync(scripts, {recursive: true, encoding: 'utf8'})
        .filter((file) => file.endsWith('.js') && !file.startsWith('third-party'));
    const patterns = [
        /editorHost\.send\(\s*'(\w+)'/g,                     // item → WORKSPACE (hosts/workspace-host.js)
        /sendToItem\(\s*\w+\s*,\s*'(\w+)'/g,                  // WORKSPACE → item
        /focusItem\(\s*\w+\s*,\s*'(\w+)'/g,                   // focusItem(item, 'editQuery')
        /\bpost\([^,]+,[^,]+,\s*'(\w+)'/g,                     // MedsyntaxProtocol.post(target, origin, type)
        /onWorkspaceMessage\([^,]+,\s*'(\w+)'/g,
        /\bonMessage\(\s*'(\w+)'/g,                             // item.js
    ];
    /** @type {{file: string, type: string, direction?: 'toWorkspace'}[]} */
    const found = [];
    for (const file of files) {
        const source = fs.readFileSync(path.join(scripts, file), 'utf8');
        for (const pattern of patterns) {
            for (const [, type] of source.matchAll(pattern)) {
                found.push({file, type});
            }
        }
        // the WORKSPACE's switch over the messages from its items
        if (file.endsWith('workspace.js')) {
            const handler = source.slice(source.indexOf('// --- Messages from the items'));
            for (const [, type] of handler.slice(0, handler.indexOf('\n});')).matchAll(/case '(\w+)':/g)) {
                found.push({file, type, direction: 'toWorkspace'});
            }
        }
    }
    assert.ok(found.length > 20, 'the patterns still find the calls (' + found.length + ')');
    const unknown = found.filter(({type, direction}) => direction
        ? !(type in MedsyntaxProtocol[direction]) : !(type in toWorkspace) && !(type in toItem));
    assert.deepEqual(unknown, []);
});
