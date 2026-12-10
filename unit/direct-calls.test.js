// Unit tests for the direct calls between the WORKSPACE and its items (site/scripts/infra/direct-calls.js), without a
// browser: npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxDirectCalls} from '../site/scripts/infra/direct-calls.js';

const {itemCalls, workspaceCalls, offerItem, offerWorkspace, ofItem, ofWorkspace} = MedsyntaxDirectCalls;
const callsNamed = (names) => Object.fromEntries(names.map((name) => [name, () => name]));

for (const [page, names, offer, of] of [['item', itemCalls, offerItem, ofItem],
    ['WORKSPACE', workspaceCalls, offerWorkspace, ofWorkspace]]) {
    test(`${page}: no calls until it offers them, then all of them`, () => {
        const win = {};
        assert.equal(of(win), null);
        offer(win, callsNamed(names));
        assert.deepEqual(Object.keys(of(win)).sort(), [...names].sort());
        names.forEach((name) => assert.equal(of(win)[name](), name));
        assert.throws(() => { of(win)[names[0]] = null; }, TypeError);
    });

    test(`${page}: a missing or unknown call is an error, and nothing is offered`, () => {
        const win = {};
        assert.throws(() => offer(win, callsNamed(names.slice(1))), new RegExp(names[0]));
        assert.throws(() => offer(win, callsNamed([...names, 'misspelt'])), /misspelt/);
        assert.equal(of(win), null);
    });
}

test('an item whose iframe is not in the page has no window, so no calls', () => {
    assert.equal(ofItem(null), null);
});

test('the two pages do not take each other for an item or a WORKSPACE', () => {
    const win = {};
    offerItem(win, callsNamed(itemCalls));
    assert.equal(ofWorkspace(win), null);
});
