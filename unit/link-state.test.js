// Unit tests for the EDITOR's state in its link (site/scripts/editor/link-state.js), without a browser:
// npm run unit-test. The window and the host are fakes.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({URLSearchParams});
for (const file of ['third-party/lzstring.js', 'editor/link-state.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../site/scripts', file), 'utf8'), context, {filename: file});
}
const [LZString, MedsyntaxLinkState] = vm.runInContext('[LZString, MedsyntaxLinkState]', context);
const compressed = (text) => LZString.compressToEncodedURIComponent(text);

// A link state for this query string, and what its host was asked to do
function linkState(search = '') {
    const win = {location: {search, href: 'http://127.0.0.1:8080/index.html' + search}};
    const calls = [];
    const host = {
        linkParams: (latest) => new URLSearchParams(latest || win.location.search),
        saveLink: (queryParams) => calls.push(queryParams.toString()),
        dropPendingLink: () => calls.push('drop'),
    };
    return {link: MedsyntaxLinkState.create(win, host), calls};
}

test('read: the text of a parameter', () => {
    const {link} = linkState('?query=' + compressed('heart AND "lung"') + '&querytitle=' + compressed('Title é'));
    assert.equal(link.read('query'), 'heart AND "lung"');
    assert.equal(link.read('querytitle'), 'Title é');
});

test('read: nothing for a missing, empty or malformed parameter', () => {
    for (const search of ['', '?query', '?query=', '?query=%E0%A4%A', '?other=1']) {
        assert.equal(linkState(search).link.read('query'), '', search);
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
