// What is counted in Matomo (site/scripts/infra/usage.js), and above all what never is: npm run unit-test. In the
// pages themselves: playwright/usage.spec.ts.

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {MedsyntaxUsage} from '../site/scripts/infra/usage.js';
import {asWindow} from './fakes.js';

/** @import {UsagePage} from '../site/scripts/infra/usage.js' */

const matomo = 'https://matomo.example/';
const address = 'https://site.example/medsyntax/';
const config = {matomo, sites: [{address, siteId: 7}]};

/**
 * A window at this address, with what it sent.
 * @param {string} href
 * @param {{referrer?: string, navigator?: object, storageBlocked?: boolean, offline?: boolean}} [options]
 */
function fakeWindow(href, {referrer = '', navigator = {}, storageBlocked = false, offline = false} = {}) {
    /** @type {{url: URL, options: RequestInit}[]} */
    const sent = [];
    /** @type {Record<string, (event: object) => void>} */
    const listeners = {};
    /** @type {Map<string, string>} */
    const stored = new Map();
    const win = {
        location: new URL(href),
        navigator,
        document: {
            referrer,
            title: 'MedSyntax: secret title',
            addEventListener(/** @type {string} */ type, /** @type {(event: object) => void} */ listener) {
                listeners[type] = listener;
            },
        },
        get localStorage() {
            if (storageBlocked) throw new Error('blocked');
            return {
                getItem: (/** @type {string} */ key) => stored.get(key) ?? null,
                setItem: (/** @type {string} */ key, /** @type {string} */ value) => stored.set(key, value),
                removeItem: (/** @type {string} */ key) => stored.delete(key),
            };
        },
        async fetch(/** @type {string} */ url, /** @type {RequestInit} */ options) {
            sent.push({url: new URL(url), options});
            if (offline) throw new TypeError('Failed to fetch');
        },
    };
    return {
        win: asWindow(win),
        sent,
        /** The parameters of each request, without the random ones. */
        parameters: () => sent.map(({url}) => {
            const {rand, pv_id: pageView, ...rest} = Object.fromEntries(url.searchParams);
            assert.match(rand, /^\d+$/);
            assert.match(pageView, /^[0-9a-z]{6}$/);
            return rest;
        }),
        /** An event on an element that matches only this selector. */
        fire(/** @type {string} */ type, /** @type {string} */ matching) {
            listeners[type]?.({target: {closest: (/** @type {string} */ selector) =>
                selector.split(', ').includes(matching) ? {} : null}});
        },
        listeners,
    };
}

const always = {idsite: '7', rec: '1', apiv: '1', send_image: '0'};

test('a page view: exactly these fields, without cookies or referrer', () => {
    /** @type {[UsagePage, string, string][]} */
    const pages = [['EDITOR', '', 'MedSyntax'], ['WORKSPACE', 'workspace/', 'MedSyntaxMulti']];
    for (const [page, path, title] of pages) {
        const {win, sent, parameters} = fakeWindow(address + path);
        MedsyntaxUsage.setUp(win, page, config);
        assert.deepEqual(parameters(), [{...always, url: address + path, action_name: title}]);
        assert.equal(sent[0].url.origin + sent[0].url.pathname, matomo + 'matomo.php');
        assert.deepEqual(sent[0].options,
            {mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true});
    }
});

test('an action: its name only, with the page view it belongs to', () => {
    const {win, sent, parameters, fire} = fakeWindow(address + 'workspace/');
    MedsyntaxUsage.setUp(win, 'WORKSPACE', config);
    fire('click', '[data-part="copy"]');
    fire('change', '#database-choice');
    const event = {...always, url: address + 'workspace/', ca: '1', e_c: 'WORKSPACE'};
    assert.deepEqual(parameters().slice(1), [{...event, e_a: 'copy query'}, {...event, e_a: 'choose database'}]);
    assert.equal(new Set(sent.map(({url}) => url.searchParams.get('pv_id'))).size, 1);
});

test('nothing for another element, another type of event, or the document itself', () => {
    const {win, sent, fire, listeners} = fakeWindow(address);
    MedsyntaxUsage.setUp(win, 'EDITOR', config);
    fire('click', '#clear-button');
    fire('change', '#demo-button');
    listeners.click({target: {}});
    listeners.click({target: null});
    assert.equal(sent.length, 1);
});

test('no query, title or link is ever sent, from any link format', () => {
    const cases = JSON.parse(readFileSync(new URL('./cases/links.json', import.meta.url), 'utf8'));
    /** @type {[UsagePage, string, {link: string}[]][]} */
    const pages = [['EDITOR', '', cases.editor], ['WORKSPACE', 'workspace/', cases.workspace]];
    for (const [page, path, links] of pages) {
        for (const {link} of links) {
            const href = new URL(link, address + path).href;
            const {win, parameters, fire} = fakeWindow(href, {referrer: href});
            MedsyntaxUsage.setUp(win, page, config);
            fire('click', page === 'EDITOR' ? '#copy-link-button' : '[data-part="copy"]');
            const [view, action] = parameters();
            assert.deepEqual(view, {...always, url: address + path, action_name: view.action_name});
            assert.ok(!view.action_name.includes('secret'));
            assert.deepEqual(action, {...always, url: address + path, ca: '1', e_c: page, e_a: action.e_a});
        }
    }
});

test('of another site that links here, only its origin', () => {
    /** @type {[string, string | undefined][]} */
    const referrers = [
        ['https://library.example/guide?reader=42#top', 'https://library.example/'],
        [address + '?query=secret', undefined], // our own
        ['', undefined],
    ];
    for (const [referrer, expected] of referrers) {
        const {win, parameters} = fakeWindow(address, {referrer});
        MedsyntaxUsage.setUp(win, 'EDITOR', config);
        assert.equal(parameters()[0].urlref, expected, referrer);
    }
});

test('nothing is sent when it is off, elsewhere, or not wanted', () => {
    /** @type {[string, ReturnType<typeof fakeWindow>, object][]} */
    const cases = [
        ['no Matomo', fakeWindow(address), {...config, matomo: ''}],
        ['a local server', fakeWindow('http://127.0.0.1:8080/index.html'), config],
        ['another copy on the same host', fakeWindow('https://site.example/other/'), config],
        ['Do Not Track', fakeWindow(address, {navigator: {doNotTrack: '1'}}), config],
        ['Global Privacy Control', fakeWindow(address, {navigator: {globalPrivacyControl: true}}), config],
    ];
    for (const [name, {win, sent, fire}, used] of cases) {
        MedsyntaxUsage.setUp(win, 'EDITOR', /** @type {typeof config} */ (used));
        fire('click', '#demo-button');
        assert.deepEqual(sent, [], name);
    }
});

test('the privacy page knows whether an address is counted at all', () => {
    const measured = (/** @type {string} */ href, used = config) =>
        MedsyntaxUsage.isMeasured(fakeWindow(href).win, used);
    assert.equal(measured(address + 'privacy.html'), true);
    assert.equal(measured('http://127.0.0.1:8080/privacy.html'), false);
    assert.equal(measured(address + 'privacy.html', {...config, matomo: ''}), false);
});

test('an opt-out counts at once, also on a page that is open, until it is taken back', () => {
    const {win, sent, fire} = fakeWindow(address);
    MedsyntaxUsage.setUp(win, 'EDITOR', config);
    assert.equal(MedsyntaxUsage.isOptedOut(win), false);
    assert.equal(MedsyntaxUsage.setOptedOut(win, true), true);
    assert.equal(MedsyntaxUsage.isOptedOut(win), true);
    fire('click', '#demo-button');
    assert.equal(sent.length, 1);
    MedsyntaxUsage.setOptedOut(win, false);
    fire('click', '#demo-button');
    assert.equal(sent.length, 2);
});

test('with storage blocked the page works, and the opt-out says it isn\'t kept', () => {
    const {win, sent} = fakeWindow(address, {storageBlocked: true});
    MedsyntaxUsage.setUp(win, 'EDITOR', config);
    assert.equal(sent.length, 1);
    assert.equal(MedsyntaxUsage.setOptedOut(win, true), false);
    assert.equal(MedsyntaxUsage.isOptedOut(win), false);
});

test('a request that fails is forgotten', async () => {
    const {win, sent} = fakeWindow(address, {offline: true});
    MedsyntaxUsage.setUp(win, 'EDITOR', config);
    // An unhandled rejection would fail this test.
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(sent.length, 1);
});
