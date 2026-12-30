// What the service worker (site/sw.js) does with a failing network or install, with fake caches and fetch:
// npm run unit-test. In the browsers: playwright/offline.spec.ts.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (/** @type {string[]} */ ...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const removed = read('site', 'sw.js') === read('tools', 'remove-sw.js') && 'site/sw.js is tools/remove-sw.js';

const page = 'https://example.org/medsyntaxqa/index.html';

/** @typedef {{status: number, cached?: boolean}} FakeResponse */
/** @typedef {Record<string, FakeResponse | undefined>} Stored */

/**
 * The worker with these caches (name → the answer each has for every request) and this network.
 * @param {{stored?: Stored, fetch: () => Promise<FakeResponse>, addAllFails?: boolean}} options
 */
function load({stored = {}, fetch, addAllFails = false}) {
    /** @type {Record<string, (event: object) => void>} */
    const listeners = {};
    const caches = {
        async has(/** @type {string} */ name) { return name in stored; },
        async open(/** @type {string} */ name) {
            stored[name] ??= undefined;
            return {
                async match() { return stored[name]; },
                async addAll() { if (addAllFails) throw new Error('offline'); },
                async add() {},
            };
        },
        async match() { return Object.values(stored).find(Boolean); },
        async delete(/** @type {string} */ name) { delete stored[name]; },
    };
    vm.runInNewContext(read('site', 'sw.js'), {caches, fetch, URL, Promise, setTimeout, console, AbortSignal,
        Request: class {}, self: {location: {href: 'https://example.org/medsyntaxqa/sw.js'}, skipWaiting() {},
            addEventListener(/** @type {string} */ type, /** @type {(event: object) => void} */ listener) {
                listeners[type] = listener;
            }}});
    return {
        stored,
        /** The worker's answer, or undefined when it leaves the request to the browser. */
        answer(url = page) {
            /** @type {Promise<FakeResponse> | undefined} */
            let response;
            listeners.fetch({request: {method: 'GET', url},
                respondWith(/** @type {Promise<FakeResponse>} */ value) { response = value; }});
            return /** @type {Promise<FakeResponse>} */ (response);
        },
        install() {
            /** @type {Promise<void> | undefined} */
            let done;
            listeners.install({waitUntil(/** @type {Promise<void>} */ value) { done = value; }});
            return /** @type {Promise<void>} */ (done);
        },
    };
}

const answers = (/** @type {number} */ status) => async () => ({status});

test('a server error gives the cached file, if there is one', {skip: removed}, async () => {
    const cached = {status: 200, cached: true};
    assert.equal(await load({stored: {'medsyntax-dev': cached}, fetch: answers(503)}).answer(), cached);
    assert.equal((await load({fetch: answers(503)}).answer()).status, 503);
});

test('other answers of the server are passed on', {skip: removed}, async () => {
    const worker = load({stored: {'medsyntax-dev': {status: 200}}, fetch: answers(404)});
    assert.equal((await worker.answer()).status, 404);
});

test('requests to Matomo, in a folder of the site, are left to the browser', {skip: removed}, () => {
    const worker = load({stored: {'medsyntax-dev': {status: 200}}, fetch: answers(200)});
    assert.equal(worker.answer('https://example.org/medsyntaxqa/matomo/matomo.php?idsite=1'), undefined);
    assert.equal(worker.answer('https://example.org/medsyntaxqa/matomo/index.php'), undefined);
});

test('a failed install leaves no cache behind, and keeps one that was there', {skip: removed}, async () => {
    const fresh = load({fetch: answers(200), addAllFails: true});
    await assert.rejects(fresh.install());
    assert.deepEqual(Object.keys(fresh.stored), []);
    const again = load({stored: {'medsyntax-dev': {status: 200}}, fetch: answers(200), addAllFails: true});
    await assert.rejects(again.install());
    assert.deepEqual(Object.keys(again.stored), ['medsyntax-dev']);
});
