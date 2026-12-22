// Unit tests for the EDITOR's state in its link (site/scripts/editor/link-state.js), without a browser:
// npm run unit-test. The window and the host are fakes.

import assert from 'node:assert/strict';
import test from 'node:test';
import LZString from '../site/scripts/third-party/lzstring.js';
import {MedsyntaxLinkState} from '../site/scripts/editor/link-state.js';
import {asHost, asWindow} from './fakes.js';

// The pages load it with a classic script tag: a global, used only when a function is called
globalThis.LZString = LZString;
const compressed = (/** @type {string} */ text) => LZString.compressToEncodedURIComponent(text);

/**
 * A link state for this link (its query string and #), and what its host was asked to do
 * @param {string} [link]
 */
function linkState(link = '') {
    const {href, search, hash} = new URL(link, 'http://127.0.0.1:8080/index.html');
    const win = {location: {href, search, hash}};
    /** @type {string[]} */
    const calls = [];
    const host = asHost({
        linkParams: (/** @type {string | null} */ latest) => new URLSearchParams(latest || MedsyntaxLinkState.stateInLink(win.location)),
        saveLink: (/** @type {URLSearchParams} */ queryParams) => calls.push(queryParams.toString()),
        dropPendingLink: () => calls.push('drop'),
    });
    return {link: MedsyntaxLinkState.create(asWindow(win), host), calls};
}

test('read: the text of a parameter', () => {
    const {link} = linkState('?query=' + compressed('heart AND "lung"') + '&querytitle=' + compressed('Title é'));
    assert.equal(link.read('query'), 'heart AND "lung"');
    assert.equal(link.read('querytitle'), 'Title é');
});

test('read: after the #, or else in the query string of an older link', () => {
    const after = '#querytitle=' + compressed('New') + '&query=' + compressed('new');
    assert.equal(linkState(after).link.read('query'), 'new');
    assert.equal(linkState(after).link.read('querytitle'), 'New');
    const both = linkState('?query=' + compressed('old') + '&querytitle=' + compressed('Old') + '#query=' + compressed('new'));
    // Only the state after the #: the query string is read only without one.
    assert.equal(both.link.read('query'), 'new');
    assert.equal(both.link.read('querytitle'), '');
});

test('stateInLink: after the # only when it holds query or querytitle', () => {
    const at = (/** @type {string} */ link) => MedsyntaxLinkState.stateInLink(new URL(link, 'http://host/index.html'));
    assert.equal(at('?query=a#querytitle=b'), 'querytitle=b');
    assert.equal(at('?query=a#query='), 'query=');
    // A # added to an older link (an anchor, a tool) leaves its state in the query string.
    assert.equal(at('?query=a&querytitle=b#top'), 'query=a&querytitle=b');
    assert.equal(at('?query=a#queryx=1'), 'query=a');
    assert.equal(at('?query=a#'), 'query=a');
    assert.equal(at(''), '');
    assert.equal(at('?ws=1#querytitle=t&query=a'), 'querytitle=t&query=a');
});

test('read: nothing for a missing, empty or malformed parameter', () => {
    for (const link of ['', '?query', '?query=', '?query=%E0%A4%A', '?other=1', '#', '#query=', '#query=%E0%A4%A',
        '#other=1']) {
        assert.equal(linkState(link).link.read('query'), '', link);
    }
});

test('save and clear keep the other parameters, and start from the last state', () => {
    const {link, calls} = linkState('?other=1');
    link.save('query', 'heart');
    link.save('querytitle', 'Title');
    link.clear('query');
    const states = calls.map((call) => Object.fromEntries(new URLSearchParams(call)));
    assert.deepEqual(states, [
        {other: '1', query: compressed('heart')},
        {other: '1', query: compressed('heart'), querytitle: compressed('Title')},
        {other: '1', query: '', querytitle: compressed('Title')},
    ]);
});

test('save: the same state is saved once', () => {
    const {link, calls} = linkState();
    link.save('query', 'heart');
    link.save('query', 'heart');
    assert.equal(calls.length, 1);
});

test('restore: shows the link and saves nothing, until it is done', () => {
    const {link, calls} = linkState('?query=' + compressed('heart') + '&querytitle=' + compressed('Title'));
    let shown;
    link.restore((state) => {
        shown = {...state};
        link.save('query', 'cleaned up');
    });
    assert.deepEqual(shown, {query: 'heart', title: 'Title'});
    assert.deepEqual(calls, ['drop']);
    link.save('query', 'lung');
    assert.equal(new URLSearchParams(calls[1]).get('query'), compressed('lung'));
});

test('restore: saving works again after an error', () => {
    const {link, calls} = linkState();
    assert.throws(() => link.restore(() => { throw new Error('rendering'); }), /rendering/);
    link.save('query', 'heart');
    assert.equal(calls.length, 2);
});
