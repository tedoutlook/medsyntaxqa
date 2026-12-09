// Unit tests for the messages between the WORKSPACE and its items (site/scripts/infra/protocol.js), without a
// browser: npm run unit-test

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../site/scripts/infra/protocol.js'), 'utf8'), context,
    {filename: 'infra/protocol.js'});
const MedsyntaxProtocol = vm.runInContext('MedsyntaxProtocol', context);
const {toWorkspace, toItem, message, post, updateUrlPayload, parseUpdateUrlPayload, isMessage,
    onWorkspaceMessage} = MedsyntaxProtocol;
const plain = (value) => JSON.parse(JSON.stringify(value));

const origin = 'http://127.0.0.1:8080';

// A window that records what is posted to it and the listeners added to it
function fakeWindow(parent) {
    const win = {location: {origin}, posted: [], listeners: [],
        postMessage(data, targetOrigin) { this.posted.push({data, targetOrigin}); },
        addEventListener(type, listener) { this.listeners.push({type, listener}); }};
    win.parent = parent || win;
    return win;
}

test('the message types of each direction', () => {
    assert.deepEqual(Object.keys(toWorkspace), ['updateUrl', 'setEditMode', 'moveFocus', 'centerItem',
        'selectNumber', 'focusTitle', 'queryBoxLeft', 'pointerState', 'itemResized']);
    assert.deepEqual(Object.keys(toItem), ['focusItem', 'itemState', 'references', 'setTitle', 'hideQueryBox',
        'editQuery', 'clearQuery']);
    assert.ok(Object.isFrozen(toWorkspace) && Object.isFrozen(toItem));
});

test('message: the format both pages use', () => {
    assert.deepEqual(plain(message('setEditMode', true)), {status: 'success', type: 'setEditMode', payload: true});
    assert.throws(() => message('setEditmode', true), /Unknown message type: setEditmode/);
});

test('post: to our own origin only', () => {
    const target = fakeWindow();
    post(target, origin, 'focusItem', null);
    assert.deepEqual(plain(target.posted), [{data: {status: 'success', type: 'focusItem', payload: null},
        targetOrigin: origin}]);
    // An unknown type is logged and not sent: the code that sends it keeps running.
    const errors = [];
    context.console = {error: (text) => errors.push(text)};
    assert.equal(post(target, origin, 'nothing', null), false);
    assert.equal(target.posted.length, 1);
    assert.deepEqual(errors, ['Unknown message type, not sent: nothing']);
});

test('updateUrl payload: <id>%index%<query string>, and back', () => {
    const queryString = 'query=abc&querytitle=Q';
    assert.equal(updateUrlPayload(3, queryString), '3%index%query=abc&querytitle=Q');
    assert.deepEqual(plain(parseUpdateUrlPayload(updateUrlPayload(3, queryString))), {id: '3', queryString});
    // Only the first separator counts
    assert.deepEqual(plain(parseUpdateUrlPayload('3%index%a%index%b')), {id: '3', queryString: 'a%index%b'});
    assert.deepEqual(plain(parseUpdateUrlPayload('3')), {id: '3', queryString: ''});
});

test('isMessage: only ours, from the right window and origin', () => {
    const workspace = fakeWindow();
    const item = fakeWindow(workspace);
    const event = (data, source = workspace, from = origin) => ({data, source, origin: from});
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
    const received = [];
    onWorkspaceMessage(item, 'setTitle', (payload) => received.push(payload));
    const [{type, listener}] = item.listeners;
    assert.equal(type, 'message');
    listener({data: message('setTitle', 'Title'), source: workspace, origin});
    listener({data: message('focusItem', null), source: workspace, origin});
    listener({data: message('setTitle', 'Other'), source: item, origin});
    assert.deepEqual(received, ['Title']);
    assert.throws(() => onWorkspaceMessage(item, 'setEditMode', () => {}), /Unknown message type/);
});

// Every type the pages send, listen for or handle, written in the sources, is in the protocol: a typo fails here,
// not in the browser.
test('the types in the sources are known', () => {
    const scripts = path.join(__dirname, '../site/scripts');
    const files = fs.readdirSync(scripts, {recursive: true})
        .filter((file) => file.endsWith('.js') && !file.startsWith('third-party'));
    const patterns = [
        /editorHost\.send\(\s*'(\w+)'/g,                     // item → WORKSPACE (hosts/workspace-host.js)
        /sendToItem\(\s*\w+\s*,\s*'(\w+)'/g,                  // WORKSPACE → item
        /focusItem\(\s*\w+\s*,\s*'(\w+)'/g,                   // focusItem(item, 'editQuery')
        /\bpost\([^,]+,[^,]+,\s*'(\w+)'/g,                     // MedsyntaxProtocol.post(target, origin, type)
        /onWorkspaceMessage\([^,]+,\s*'(\w+)'/g,
        /\bonMessage\(\s*'(\w+)'/g,                             // item.js
    ];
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
