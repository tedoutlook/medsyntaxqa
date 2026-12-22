// Unit tests for the direct calls between the WORKSPACE and its items (site/scripts/infra/direct-calls.js), without a
// browser: npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxDirectCalls} from '../site/scripts/infra/direct-calls.js';
import {asWindow} from './fakes.js';

/** @import {ItemCalls} from '../site/scripts/infra/direct-calls.js' */

const {itemCalls, workspaceCalls, offerItem, offerWorkspace, ofItem, ofWorkspace} = MedsyntaxDirectCalls;
/** @typedef {Record<string, () => string>} NamedCalls Calls that return their own name */
const callsNamed = (/** @type {readonly string[]} */ names) =>
    /** @type {NamedCalls} */ (Object.fromEntries(names.map((name) => [name, () => name])));

/**
 * The offer and of of one page, for calls of any name: the tests offer wrong ones too.
 * @typedef {[string, readonly string[], (win: Window, calls: NamedCalls) => void,
 *     (win: Window) => Readonly<NamedCalls> | null]} Page
 */
/** @type {Page[]} */
const pages = /** @type {Page[]} */ (/** @type {unknown} */ ([['item', itemCalls, offerItem, ofItem],
    ['WORKSPACE', workspaceCalls, offerWorkspace, ofWorkspace]]));

for (const [page, names, offer, of] of pages) {
    test(`${page}: no calls until it offers them, then all of them`, () => {
        const win = asWindow({});
        assert.equal(of(win), null);
        offer(win, callsNamed(names));
        const calls = /** @type {Record<string, unknown>} */ (of(win));
        assert.deepEqual(Object.keys(calls).sort(), [...names].sort());
        names.forEach((name) => assert.equal(/** @type {NamedCalls} */ (calls)[name](), name));
        assert.throws(() => { calls[names[0]] = null; }, TypeError);
    });

    test(`${page}: a missing or unknown call is an error, and nothing is offered`, () => {
        const win = asWindow({});
        assert.throws(() => offer(win, callsNamed(names.slice(1))), new RegExp(names[0]));
        assert.throws(() => offer(win, callsNamed([...names, 'misspelt'])), /misspelt/);
        assert.equal(of(win), null);
    });
}

test('an item whose iframe is not in the page has no window, so no calls', () => {
    assert.equal(ofItem(null), null);
});

test('the two pages do not take each other for an item or a WORKSPACE', () => {
    const win = asWindow({});
    offerItem(win, /** @type {ItemCalls} */ (/** @type {unknown} */ (callsNamed(itemCalls))));
    assert.equal(ofWorkspace(win), null);
});
