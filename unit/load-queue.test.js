// Unit tests for the order in which the WORKSPACE's items load (site/scripts/workspace/load-queue.js), without a
// browser: npm run unit-test.

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxLoadQueue} from '../site/scripts/workspace/load-queue.js';

/**
 * A queue of two at once, with what it did: '+a' loads a, '?a' lets it wait.
 * @param {string} [items] Added at the start, one letter each.
 */
function queueOfTwo(items = '') {
    /** @type {string[]} */
    const log = [];
    const queue = MedsyntaxLoadQueue.createLoadQueue({
        atOnce: 2,
        load: (/** @type {string} */ item) => log.push('+' + item),
        wait: (/** @type {string} */ item) => log.push('?' + item),
    });
    [...items].forEach(queue.add);
    /** What it did since the last call, once the next ones have got their turn. */
    const did = async () => {
        await Promise.resolve();
        return log.splice(0).join(' ');
    };
    return {queue, did};
}

test('at most two load at once; the others get their turn in order', async () => {
    const {queue, did} = queueOfTwo('abcde');
    assert.equal(await did(), '+a +b ?c ?d ?e');
    queue.leave('b');
    assert.equal(await did(), '+c');
    queue.leave('a');
    queue.leave('c');
    assert.equal(await did(), '+d +e');
    queue.leave('d');
    queue.leave('e');
    assert.equal(await did(), '');
    queue.add('f');
    assert.equal(await did(), '+f');
});

test('an item that is loading loads again at once, and keeps its one place', async () => {
    const {queue, did} = queueOfTwo('abc');
    queue.add('a');
    assert.equal(await did(), '+a +b ?c +a');
    queue.leave('a');
    assert.equal(await did(), '+c');
});

test('an item that waits and is added again waits once, in the same place', async () => {
    const {queue, did} = queueOfTwo('abcd');
    queue.add('c');
    assert.equal(await did(), '+a +b ?c ?d ?c');
    queue.leave('a');
    assert.equal(await did(), '+c');
    queue.leave('b');
    queue.leave('c');
    assert.equal(await did(), '+d');
});

test('the item the user goes to loads at once, also above the limit; the others then wait for room', async () => {
    const {queue, did} = queueOfTwo('abcde');
    await did();
    queue.now('e');
    queue.now('a'); // it is loading already
    queue.now('x'); // not in the queue
    assert.equal(await did(), '+e');
    queue.leave('a');
    assert.equal(await did(), '');
    queue.leave('b');
    assert.equal(await did(), '+c');
});

test('taking every item out starts none of them, and a new one comes after those that wait', async () => {
    const {queue, did} = queueOfTwo('abcd');
    await did();
    [...'abcd'].forEach(queue.leave);
    assert.equal(await did(), '');

    [...'efg'].forEach(queue.add);
    await did();
    queue.leave('e');
    queue.add('h');
    assert.equal(await did(), '?h +g');
});

test('an item that is not in the queue can be done', async () => {
    const {queue, did} = queueOfTwo('abc');
    await did();
    queue.leave('x');
    assert.equal(await did(), '');
});
