// Unit tests for the timing of the moments the user waits for (site/scripts/infra/timing-marks.js), without a browser:
// npm run unit-test. Each window is a fake with its own performance timeline; all share one clock, as in a browser.

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxTimingMarks} from '../site/scripts/infra/timing-marks.js';
import {asWindow} from './fakes.js';

/** @import {WaitName} from '../site/scripts/infra/timing-marks.js' */

const {start, end, cancel, record, durations, isWaiting, forgetDurations, startPrefix} = MedsyntaxTimingMarks;

// The time since the epoch, in ms, that the test sets
const clock = {now: 0};

/** @typedef {{name: string, entryType: 'mark', startTime: number, detail: unknown}} FakeMark */

/**
 * A window with a performance timeline: user timing marks only. timeOrigin: when its page started.
 * @param {number} [timeOrigin]
 */
function fakeWindow(timeOrigin = 0) {
    /** @type {FakeMark[]} */
    let marks = [];
    const performance = {
        timeOrigin,
        now: () => clock.now - timeOrigin,
        /**
         * @param {string} name
         * @param {{detail?: unknown}} [options]
         */
        mark(name, {detail} = {}) {
            marks.push({name, entryType: 'mark', startTime: clock.now - timeOrigin, detail: structuredClone(detail)});
        },
        getEntriesByName: (/** @type {string} */ name, /** @type {string} [type] */ type) => marks.filter((mark) => mark.name === name && (!type || type === 'mark')),
        getEntriesByType: (/** @type {string} */ type) => (type === 'mark' ? [...marks] : []),
        clearMarks(/** @type {string} [name] */ name) {
            marks = name === undefined ? [] : marks.filter((mark) => mark.name !== name);
        },
    };
    return Object.assign(asWindow({performance}),
        {startMarks: () => marks.filter((mark) => mark.name.startsWith(startPrefix))});
}

test('a wait that ends is recorded with its duration, and its start mark is gone', () => {
    const win = fakeWindow();
    clock.now = 0;
    start(win, 'itemReady', 3);
    clock.now = 250;
    assert.equal(end(win, 'itemReady', 3), 250);
    assert.deepEqual(durations(win), [{name: 'itemReady', key: 3, ms: 250}]);
    assert.deepEqual(win.startMarks(), []);
});

test('waits with another name or key are apart', () => {
    const win = fakeWindow();
    clock.now = 0;
    start(win, 'itemReady', 1);
    clock.now = 10;
    start(win, 'itemReady', 2);
    start(win, 'references');
    clock.now = 30;
    assert.equal(end(win, 'itemReady', 2), 20);
    assert.equal(end(win, 'itemReady', 1), 30);
    assert.equal(end(win, 'references'), 20);
});

test('a second start keeps the first, unless restart', () => {
    const win = fakeWindow();
    clock.now = 0;
    start(win, 'itemReady', 1);
    clock.now = 100;
    start(win, 'itemReady', 1);
    clock.now = 300;
    assert.equal(end(win, 'itemReady', 1), 300);

    start(win, 'link');
    clock.now = 400;
    start(win, 'link', '', {restart: true});
    clock.now = 650;
    assert.equal(end(win, 'link'), 250);
});

test('an end without a start, or after cancel, records nothing', () => {
    const win = fakeWindow();
    assert.equal(end(win, 'itemState'), null);
    start(win, 'itemReady', 1);
    cancel(win, 'itemReady', 1);
    assert.equal(end(win, 'itemReady', 1), null);
    assert.deepEqual(durations(win), []);
});

test('a start the WORKSPACE puts in an item counts on the item\'s clock', () => {
    // The WORKSPACE's page started 5 s before the item's, so their own times differ: the marks are on a common clock.
    const item = fakeWindow(6000);
    clock.now = 6100;
    start(item, 'itemState');
    clock.now = 6180;
    assert.equal(end(item, 'itemState'), 80);
    assert.deepEqual(durations(item).map(({name}) => name), ['itemState']);
});

test('only the newest 200 durations are kept', () => {
    const win = fakeWindow();
    for (let ms = 1; ms <= 205; ms++) {
        record(win, 'visualisation', '', ms);
    }
    const kept = durations(win);
    assert.equal(kept.length, 200);
    assert.equal(kept[0].ms, 6);
    assert.equal(kept.at(-1)?.ms, 205);
});

test('isWaiting says whether a wait of that name, with any key, has begun and not ended', () => {
    const win = fakeWindow();
    assert.equal(isWaiting(win, 'itemReady'), false);
    start(win, 'itemReady', '7');
    assert.equal(isWaiting(win, 'itemReady'), true);
    assert.equal(isWaiting(win, 'itemState'), false);
    // A name that only begins one: no wait of its own.
    assert.equal(isWaiting(win, /** @type {WaitName} */ ('item')), false);
    end(win, 'itemReady', '7');
    assert.equal(isWaiting(win, 'itemReady'), false);
});

test('forgetDurations clears the durations, and a wait that began still ends and counts', () => {
    const win = fakeWindow();
    record(win, 'visualisation', '', 5);
    clock.now = 1000;
    start(win, 'link');
    forgetDurations(win);
    assert.deepEqual(durations(win), []);
    clock.now = 1200;
    assert.equal(end(win, 'link'), 200);
    assert.deepEqual(durations(win), [{name: 'link', key: '', ms: 200}]);
});

test('a window without a performance timeline (gone, or a fake one) is no error', () => {
    const win = asWindow({});
    assert.doesNotThrow(() => start(win, 'link'));
    assert.equal(end(win, 'link'), null);
    assert.doesNotThrow(() => cancel(win, 'link'));
    assert.equal(record(win, 'visualisation', '', 5), 5);
    assert.equal(isWaiting(win, 'link'), false);
    assert.doesNotThrow(() => forgetDurations(win));
});
