// Bombadil spec for the EDITOR opened directly (site/index.html, without ws).
// Bombadil explores the page with random clicks, typing, Back, Forward and Reload, and checks these properties in
// every state it reaches. Run it with `npm run bombadil` while `npm start` serves the site.

import {always, eventually, extract} from '@antithesishq/bombadil';
import {actions, getFingerprint, registerCustomAction, weighted} from '@antithesishq/bombadil/browser';
import {defaultActions} from '@antithesishq/bombadil/browser/defaults';
// Bombadil's own helpers for its default clicks; available at runtime, but not in the package's type exports
// @ts-ignore
import {ClickablePoints, Viewport, isVisible, queryAll} from '@antithesishq/bombadil/browser/dom';

// No uncaught exceptions, unhandled rejections, console errors or HTTP error codes.
export * from '@antithesishq/bombadil/browser/defaults/properties';

// --- What the properties look at ---

// The EDITOR's own page, not another page of the site that exploration reached
const onEditor = extract((state) => state.document.getElementById('query-input1') !== null);

// Number of open scope edits (the dynamic input)
const openScopeEdits = extract((state) => state.document.querySelectorAll('.dynamic-input').length);

// The query box and the query in the link (LZString, like editor/link-state.js)
const queryBox = extract((state) => {
    const box = state.document.getElementById('query-input1') as HTMLTextAreaElement | null;
    return box ? box.value : null;
});
const linkQuery = extract((state) => {
    const compressed = new URL(state.window.location.href).searchParams.get('query');
    const lz = (state.window as any).LZString;
    if (!compressed || !lz) {
        return '';
    }
    return lz.decompressFromEncodedURIComponent(compressed) || '';
});

// --- Properties ---

// Only one scope edit can be open at a time.
export const atMostOneScopeEdit = always(() => openScopeEdits.current <= 1);

// The link keeps up with the query box: once the typing stops, the link holds what the box shows (the standalone
// host writes it after a 200 ms pause). Whitespace at the ends is ignored.
export const linkFollowsQuery = always(
    eventually(() => !onEditor.current
        || (queryBox.current ?? '').trim() === linkQuery.current.trim()).within(3, 'seconds'),
);

// --- Actions ---

// Puts the focus in the query box, so the typing below goes there.
const focusQueryBox = registerCustomAction('focusQueryBox', async (document) => {
    (document.getElementById('query-input1') as HTMLTextAreaElement | null)?.focus();
});

// Pieces of a search query: terms, operators, brackets, quotes and field tags. Only straight quotes: curly quotes
// make the EDITOR show an alert.
const queryFragment = {
    TypeText: {
        text: {Regexp: '([a-z]{1,8}|AND|OR|NOT|\\(|\\)|"|\\[tiab\\]|\\[mh\\]|\\*| ){1,4}'},
    },
} as const;

const typeQuery = actions(() => (onEditor.current ? [focusQueryBox(), queryFragment] : []));

// Clicks on the parts of the visualisation, which start a scope edit. Bombadil's default clicks only reach links,
// buttons and fields. The pointer moves there first, so the hover picks the scope, as for a user.
const visualisationPoints = extract((state) => {
    const target = state.document.getElementById('medsyntax-target1');
    if (!target) {
        return [];
    }
    const points = new ClickablePoints(new Viewport(state.window));
    const found = [];
    for (const element of queryAll(target, '*')) {
        if (element.closest('.dynamic-input') || !isVisible(state.window, element)) {
            continue;
        }
        const point = points.get(element);
        if (point) {
            found.push({fingerprint: getFingerprint(element), point});
        }
    }
    return found;
});

const clickVisualisation = actions(() => visualisationPoints.current.map(({fingerprint, point}) => ({
    Click: {fingerprint, point},
})));

export const editorActions = weighted([
    [3, defaultActions],
    [2, typeQuery],
    [2, clickVisualisation],
]);
