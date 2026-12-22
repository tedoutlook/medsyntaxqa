// Every link format the EDITOR and the WORKSPACE ever wrote keeps opening: the frozen links of cases/links.json,
// read by the code that reads links (infra/url-state.js, editor/link-state.js). The pages themselves open them in
// playwright/links-compatibility.spec.ts.

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import LZString from '../site/scripts/third-party/lzstring.js';
import {MedsyntaxUrlState} from '../site/scripts/infra/url-state.js';
import {MedsyntaxLinkState} from '../site/scripts/editor/link-state.js';
import {asHost, asWindow} from './fakes.js';

globalThis.LZString = LZString;

/**
 * @typedef {object} FrozenLinks cases/links.json
 * @property {{name: string, link: string, title: string, query: string}[]} editor
 * @property {{name: string, link: string, items: {title: string, query: string}[], database: string | null,
 *     view: string}[]} workspace
 */

/** @type {FrozenLinks} */
const cases = JSON.parse(readFileSync(new URL('./cases/links.json', import.meta.url), 'utf8'));

for (const {name, link, title, query} of cases.editor) {
    test(`EDITOR link: ${name}`, () => {
        const {href, search, hash} = new URL(link, 'http://host/index.html');
        const win = {location: {href, search, hash}};
        const linkState = MedsyntaxLinkState.create(asWindow(win), asHost({}));
        assert.equal(linkState.read('querytitle'), title);
        assert.equal(linkState.read('query'), query);
    });
}

for (const {name, link, items, database, view} of cases.workspace) {
    test(`WORKSPACE link: ${name}`, () => {
        const url = new URL(link, 'http://host/workspace/');
        const state = MedsyntaxUrlState.readLink(url.search, url.hash);
        assert.deepEqual(state.queryStrings.map((queryString) => ({
            title: MedsyntaxUrlState.param(queryString, 'querytitle'),
            query: MedsyntaxUrlState.param(queryString, 'query'),
        })), items);
        assert.equal(state.database, database);
        assert.equal(state.view === 'minimal' ? 'minimal' : 'full', view);
        // Written again in the newest format, it holds the same.
        const written = MedsyntaxUrlState.workspaceLink(url.search, {...state, view});
        assert.deepEqual(MedsyntaxUrlState.readLink(written.search, written.hash),
            {queryStrings: state.queryStrings, database, view: view === 'minimal' ? 'minimal' : null});
    });
}

test('every link format is in the frozen links, and none is left out', () => {
    assert.ok(cases.editor.some(({link}) => link.startsWith('?')), 'an EDITOR link with the state in the query string');
    assert.ok(cases.editor.some(({link}) => link.startsWith('#')), 'an EDITOR link with the state after the #');
    assert.ok(cases.workspace.some(({link}) => link.startsWith('?')), 'a link with the items in the query string');
    assert.ok(cases.workspace.some(({link}) => link.startsWith('#')), 'a link with the items after the #');
});
