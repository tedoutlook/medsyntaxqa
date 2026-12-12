// Unit tests for the WORKSPACE's link (site/scripts/infra/url-state.js) and its list as data
// (site/scripts/workspace/item-list.js), without a browser: npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import LZString from '../site/scripts/third-party/lzstring.js';
import {MedsyntaxUrlState} from '../site/scripts/infra/url-state.js';
import {MedsyntaxItemList} from '../site/scripts/workspace/item-list.js';

// The pages load it with a classic script tag: a global, used only when a function is called
globalThis.LZString = LZString;

const compress = (text) => LZString.compressToEncodedURIComponent(text);
const queryString = (title, query) => new URLSearchParams({querytitle: compress(title), query: compress(query)})
    .toString();
const {deepEqual} = assert;
const queryOf = (string) => MedsyntaxUrlState.param(string, 'query');

// --- url-state.js

test('param and withParam read and write compressed parameters', () => {
    const string = MedsyntaxUrlState.withParam('a=1', 'query', 'heart AND "lung"');
    assert.equal(new URLSearchParams(string).get('a'), '1');
    assert.equal(MedsyntaxUrlState.param(string, 'query'), 'heart AND "lung"');
    assert.equal(MedsyntaxUrlState.param(string, 'querytitle'), '');
    assert.equal(MedsyntaxUrlState.decompress('not lzstring %%'), '');
});

test('queryStringsFromLink keeps the order of the positions and drops a leading &', () => {
    const search = '?000000001iframequery=' + compress('&query=b') + '&db=pubmed&000000000iframequery='
        + compress('query=a') + '&other=x';
    deepEqual(MedsyntaxUrlState.queryStringsFromLink(search), ['query=a', 'query=b']);
    deepEqual(MedsyntaxUrlState.queryStringsFromLink(''), []);
});

test('workspaceSearch writes the items, db and view, and keeps other parameters', () => {
    const search = MedsyntaxUrlState.workspaceSearch('?other=x&000000005iframequery=old&view=full',
        {queryStrings: ['query=a', 'query=b'], database: 'ovid', view: 'minimal'});
    const params = new URLSearchParams(search);
    deepEqual([...params.keys()], ['000000000iframequery', '000000001iframequery', 'db', 'other', 'view']);
    assert.equal(params.get('db'), 'ovid');
    assert.equal(params.get('view'), 'minimal');
    deepEqual(MedsyntaxUrlState.queryStringsFromLink(search), ['query=a', 'query=b']);
});

test('workspaceSearch leaves out db for no database and view for full', () => {
    const search = MedsyntaxUrlState.workspaceSearch('?db=ovid&view=minimal',
        {queryStrings: [], database: null, view: 'full'});
    assert.equal(search, '?');
});

// A window whose history refuses changes as Safari does (an exception) or as Chrome does (ignored), while refuse is
// set; otherwise it changes the link, like a browser.
function linkWindow(refusal) {
    const timers = new Map();
    let nextTimer = 1;
    const written = [];
    const win = {refuse: true, timers, written, location: {search: '?other=x'},
        history: {replaceState(state, title, url) {
            if (win.refuse) {
                if (refusal === 'safari') {
                    throw new Error('SecurityError');
                }
                return;
            }
            written.push(url);
            win.location.search = url === '?' ? '' : url;
        }},
        setTimeout(fn) { timers.set(nextTimer, fn); return nextTimer++; },
        clearTimeout(id) { timers.delete(id); }};
    return win;
}

for (const refusal of ['safari', 'chrome']) {
    test(`the link writer retries after ${refusal} refuses a change, with the newest state`, () => {
        const win = linkWindow(refusal);
        const write = MedsyntaxUrlState.createLinkWriter(win);
        write({queryStrings: ['query=a'], database: null, view: 'full'});
        write({queryStrings: ['query=b'], database: null, view: 'full'});
        assert.equal(win.timers.size, 1);
        win.refuse = false;
        [...win.timers.values()][0]();
        assert.equal(win.written.length, 1);
        deepEqual(MedsyntaxUrlState.queryStringsFromLink(win.written[0]), ['query=b']);
        assert.equal(win.timers.size, 0);
    });
}

test('the link writer does not retry a change that was made, also an empty link', () => {
    const win = linkWindow('chrome');
    win.refuse = false;
    const write = MedsyntaxUrlState.createLinkWriter(win);
    write({queryStrings: ['query=a'], database: 'ovid', view: 'minimal'});
    win.location.search = '';
    write({queryStrings: [], database: null, view: 'full'});
    deepEqual(win.written.at(-1), '?');
    assert.equal(win.timers.size, 0);
});

// --- item-list.js

test('withItemAt, without and moved make new lists', () => {
    const list = ['a', 'b', 'c'];
    deepEqual(MedsyntaxItemList.withItemAt(list, 1, 'x'), ['a', 'x', 'b', 'c']);
    deepEqual(MedsyntaxItemList.without(list, 'b'), ['a', 'c']);
    deepEqual(MedsyntaxItemList.moved(list, 'b', 'up'), {list: ['b', 'a', 'c'], position: 0});
    deepEqual(MedsyntaxItemList.moved(list, 'b', 'down'), {list: ['a', 'c', 'b'], position: 2});
    deepEqual(list, ['a', 'b', 'c']);
});

test('referenceMapping numbers moved items and marks removed ones', () => {
    deepEqual({...MedsyntaxItemList.referenceMapping(['a', 'b', 'c'], ['a', 'c'])}, {2: '2?', 3: '2'});
    deepEqual({...MedsyntaxItemList.referenceMapping(['a', 'b'], ['x', 'a', 'b'])}, {1: '2', 2: '3'});
    deepEqual({...MedsyntaxItemList.referenceMapping(['a', 'b'], ['a', 'b', 'x'])}, {});
});

test('changeItems renumbers every item after the change, but not except', () => {
    const calls = [];
    const renumber = (item, mapping, willReload) => calls.push([item, {...mapping}, willReload]);
    MedsyntaxItemList.changeItems(['a', 'b', 'c'], ['b', 'a', 'c'], renumber, {moved: 'b', except: 'c'});
    deepEqual(calls, [['b', {1: '2', 2: '1'}, true], ['a', {1: '2', 2: '1'}, false]]);
});

test('changeItems renumbers nothing when nothing moved, unless more says so', () => {
    const calls = [];
    const renumber = (item) => calls.push(item);
    MedsyntaxItemList.changeItems(['a'], ['a', 'b'], renumber);
    deepEqual(calls, []);
    MedsyntaxItemList.changeItems(['a'], ['a', 'b'], renumber, {more: MedsyntaxItemList.restoreMapping(1)});
    deepEqual(calls, ['a', 'b']);
});

test('renumberedQueryString renumbers references and rewrites them for another database', () => {
    const string = queryString('T', '#1 OR #2');
    assert.equal(queryOf(MedsyntaxItemList.renumberedQueryString(string, {1: '2', 2: '1'})), '#2 OR #1');
    assert.equal(queryOf(MedsyntaxItemList.renumberedQueryString(string, {}, '#', 'S')), 'S1 OR S2');
    assert.equal(MedsyntaxItemList.renumberedQueryString(string, {3: '4'}), string);
});

test('title, query and isClear read an item\'s query string', () => {
    const string = queryString('  P  ', ' heart ');
    assert.equal(MedsyntaxItemList.storedTitle(string), '  P  ');
    assert.equal(MedsyntaxItemList.title(string), 'P');
    assert.equal(MedsyntaxItemList.query(string), 'heart');
    assert.equal(MedsyntaxItemList.isClear(string), false);
    assert.equal(MedsyntaxItemList.isClear(queryString(' ', ' ')), true);
    assert.equal(MedsyntaxItemList.isClear(''), true);
});

test('keptOnLoad drops clear items and renumbers the references to the others', () => {
    const kept = MedsyntaxItemList.keptOnLoad([queryString('', ''), queryString('A', 'a'),
        queryString('', ''), queryString('B', '#2 OR #1 OR #4')]);
    deepEqual(kept.map(queryOf), ['a', '#1 OR #1? OR #2']);
    // EBSCO: S3 is a reference, #3 too
    const ebsco = MedsyntaxItemList.keptOnLoad([queryString('', ''), queryString('A', 'S1 OR S2')], 'S');
    deepEqual(ebsco.map(queryOf), ['S1? OR S1']);
});

test('removalMapping and restoreMapping: Undo brings back only the last removed item', () => {
    // Item 2 is removed: #2 becomes #2?, an older #5? becomes #?.
    const afterRemoval = MedsyntaxItemList.renumberedQueryString(queryString('', '#2? OR #5?'),
        MedsyntaxItemList.removalMapping);
    assert.equal(queryOf(afterRemoval), '#? OR #?');
    const restored = MedsyntaxItemList.renumberedQueryString(queryString('', '#2? OR #3'),
        MedsyntaxItemList.restoreMapping(1));
    assert.equal(queryOf(restored), '#2 OR #3');
});

test('createUndo holds one removal until it is cleared', () => {
    const undo = MedsyntaxItemList.createUndo();
    assert.equal(undo.pending(), null);
    undo.remember({queryString: 'query=a', position: 0, replacement: null});
    assert.equal(undo.pending().position, 0);
    undo.clear();
    assert.equal(undo.pending(), null);
});
