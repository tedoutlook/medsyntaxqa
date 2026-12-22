// Unit tests for the WORKSPACE's link (site/scripts/infra/url-state.js) and its list as data
// (site/scripts/workspace/item-list.js), without a browser: npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import LZString from '../site/scripts/third-party/lzstring.js';
import {MedsyntaxUrlState} from '../site/scripts/infra/url-state.js';
import {MedsyntaxItemList} from '../site/scripts/workspace/item-list.js';
import {asWindow} from './fakes.js';

/** @import {Mapping} from '../site/scripts/workspace/item-list.js' */

// The pages load it with a classic script tag: a global, used only when a function is called
globalThis.LZString = LZString;

const compress = (/** @type {string} */ text) => LZString.compressToEncodedURIComponent(text);
const queryString = (/** @type {string} */ title, /** @type {string} */ query) => new URLSearchParams({querytitle: compress(title), query: compress(query)})
    .toString();
/** @type {typeof assert.deepEqual} */
const deepEqual = assert.deepEqual;
const queryOf = (/** @type {string} */ string) => MedsyntaxUrlState.param(string, 'query');

// --- url-state.js

test('param and withParam read and write compressed parameters', () => {
    const string = MedsyntaxUrlState.withParam('a=1', 'query', 'heart AND "lung"');
    assert.equal(new URLSearchParams(string).get('a'), '1');
    assert.equal(MedsyntaxUrlState.param(string, 'query'), 'heart AND "lung"');
    assert.equal(MedsyntaxUrlState.param(string, 'querytitle'), '');
    assert.equal(MedsyntaxUrlState.decompress('not lzstring %%'), '');
});

// The frozen links of every format: links.test.js
const qa = 'query=' + compress('a');
const qb = 'query=' + compress('b');
test('readLink reads the items, db and view after the #, and from the query string in older links', () => {
    const {search, hash} = MedsyntaxUrlState.workspaceLink('', {queryStrings: [qa, qb],
        database: 'ovid', view: 'minimal'});
    deepEqual(MedsyntaxUrlState.readLink(search, hash),
        {queryStrings: [qa, qb], database: 'ovid', view: 'minimal'});
    const old = '?000000001iframequery=' + compress('&' + qb) + '&db=pubmed&000000000iframequery='
        + compress(qa) + '&other=x';
    deepEqual(MedsyntaxUrlState.readLink(old, ''), {queryStrings: [qa, qb], database: 'pubmed',
        view: null});
    deepEqual(MedsyntaxUrlState.readLink('', ''), {queryStrings: [], database: null, view: null});
});

test('an item keeps every parameter, in order, and its query and title are compressed once in the link', () => {
    const item = 'querytitle=' + compress('Title') + '&query=' + compress('heart AND "lung" #1') + '&other=x';
    const {hash} = MedsyntaxUrlState.workspaceLink('', {queryStrings: [item, ''], database: null, view: 'full'});
    deepEqual(MedsyntaxUrlState.readLink('', hash).queryStrings, [item, '']);
    const items = JSON.parse(/** @type {string} */ (LZString.decompressFromEncodedURIComponent(
        /** @type {string} */ (new URLSearchParams(hash.slice(1)).get('items')))));
    deepEqual(items, [[['querytitle', 'Title'], ['query', 'heart AND "lung" #1'], ['other', 'x']], []]);
});

test('a broken items value gives no items', () => {
    for (const value of ['', 'not lzstring %%', compress('{"a": 1}'), compress('[[1, 2], "x", [["query"]]]')]) {
        const {queryStrings} = MedsyntaxUrlState.readLink('', '#items=' + encodeURIComponent(value));
        assert.ok(Array.isArray(queryStrings));
        assert.ok(queryStrings.every((string) => MedsyntaxUrlState.param(string, 'query') === ''), value);
    }
});

test('workspaceLink moves the items, db and view out of the query string, and keeps other parameters', () => {
    const link = MedsyntaxUrlState.workspaceLink('?other=x&000000005iframequery=old&view=full&db=embase',
        {queryStrings: [qa], database: 'ovid', view: 'minimal'});
    assert.equal(link.search, '?other=x');
    deepEqual([...new URLSearchParams(link.hash.slice(1)).keys()], ['items', 'db', 'view']);
    deepEqual(MedsyntaxUrlState.readLink(link.search, link.hash),
        {queryStrings: [qa], database: 'ovid', view: 'minimal'});
});

test('workspaceLink leaves out db for no database and view for full', () => {
    const link = MedsyntaxUrlState.workspaceLink('?db=ovid&view=minimal',
        {queryStrings: [], database: null, view: 'full'});
    assert.equal(link.search, '');
    deepEqual([...new URLSearchParams(link.hash.slice(1)).keys()], ['items']);
});

// A window whose history refuses changes as Safari does (an exception) or as Chrome does (ignored), while refuse is
// set; otherwise it changes the link, like a browser.
/** @param {'safari' | 'chrome'} refusal */
function linkWindow(refusal) {
    /** @type {Map<number, () => void>} */
    const timers = new Map();
    let nextTimer = 1;
    /** @type {string[]} */
    const written = [];
    const win = {refuse: true, timers, written, location: {pathname: '/workspace/', search: '?other=x', hash: ''},
        history: {replaceState(/** @type {unknown} */ state, /** @type {string} */ title, /** @type {string} */ url) {
            if (win.refuse) {
                if (refusal === 'safari') {
                    throw new Error('SecurityError');
                }
                return;
            }
            written.push(url);
            const parsed = new URL(url, 'http://host');
            win.location.pathname = parsed.pathname;
            win.location.search = parsed.search;
            win.location.hash = parsed.hash;
        }},
        setTimeout(/** @type {() => void} */ fn) { timers.set(nextTimer, fn); return nextTimer++; },
        clearTimeout(/** @type {number} */ id) { timers.delete(id); }};
    return Object.assign(asWindow(win), win);
}

const writtenQueryStrings = (/** @type {string} */ url) => {
    const parsed = new URL(url, 'http://host');
    return MedsyntaxUrlState.readLink(parsed.search, parsed.hash).queryStrings;
};

for (const refusal of /** @type {const} */ (['safari', 'chrome'])) {
    test(`the link writer retries after ${refusal} refuses a change, with the newest state`, () => {
        const win = linkWindow(refusal);
        const write = MedsyntaxUrlState.createLinkWriter(win);
        write({queryStrings: [qa], database: null, view: 'full'});
        write({queryStrings: [qb], database: null, view: 'full'});
        assert.equal(win.timers.size, 1);
        win.refuse = false;
        [...win.timers.values()][0]();
        assert.equal(win.written.length, 1);
        assert.ok(win.written[0].startsWith('/workspace/?other=x#items='));
        deepEqual(writtenQueryStrings(win.written[0]), [qb]);
        assert.equal(win.timers.size, 0);
    });
}

test('the link writer does not retry a change that was made, also one that empties the query string', () => {
    const win = linkWindow('chrome');
    win.refuse = false;
    win.location.search = '?000000000iframequery=' + compress(qa) + '&db=ovid';
    const write = MedsyntaxUrlState.createLinkWriter(win);
    write({queryStrings: [qa], database: 'ovid', view: 'minimal'});
    assert.equal(win.location.search, '');
    write({queryStrings: [], database: null, view: 'full'});
    assert.ok(win.written.at(-1)?.startsWith('/workspace/#items='));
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
    /** @type {unknown[]} */
    const calls = [];
    const renumber = (/** @type {string} */ item, /** @type {Mapping} */ mapping, /** @type {boolean} */ willReload) => calls.push([item, {...mapping}, willReload]);
    MedsyntaxItemList.changeItems(['a', 'b', 'c'], ['b', 'a', 'c'], renumber, {moved: 'b', except: 'c'});
    deepEqual(calls, [['b', {1: '2', 2: '1'}, true], ['a', {1: '2', 2: '1'}, false]]);
});

test('changeItems renumbers nothing when nothing moved, unless more says so', () => {
    /** @type {string[]} */
    const calls = [];
    const renumber = (/** @type {string} */ item) => calls.push(item);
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
    assert.equal(undo.pending()?.position, 0);
    undo.clear();
    assert.equal(undo.pending(), null);
});
