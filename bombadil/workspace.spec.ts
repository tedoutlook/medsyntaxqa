// Bombadil spec for the WORKSPACE (site/workspace/index.html) and its items, the EDITORs in its iframes.
// Bombadil explores the page with random clicks, typing, Back, Forward and Reload, and checks these properties in
// every state it reaches. Run it with `npm run bombadil-workspace` while `npm start` serves the site.

import {always, eventually, extract} from '@antithesishq/bombadil';
import {actions, getFingerprint, weighted} from '@antithesishq/bombadil/browser';
import {defaultActions} from '@antithesishq/bombadil/browser/defaults';
// Bombadil's own helpers for its default clicks; available at runtime, but not in the package's type exports
// @ts-ignore
import {ClickablePoints, Viewport, isVisible, queryAll} from '@antithesishq/bombadil/browser/dom';

// No uncaught exceptions, unhandled rejections, console errors or HTTP error codes.
export * from '@antithesishq/bombadil/browser/defaults/properties';

// --- What the properties look at ---

// The WORKSPACE's own page, not another page of the site that exploration reached
const onWorkspace = extract((state) => state.document.getElementById('item-list') !== null);

// Per item, in the order of the list: its badge, its title field, and what its EDITOR shows (null while its page
// isn't there or hasn't started). An open scope edit is the dynamic input, except the blank input of an empty item
// (as hasOpenScopeEdit in editor/main.js).
const itemsOnPage = extract((state) => [...state.document.querySelectorAll('#item-list > li.item')].map((li) => {
    const frame = li.querySelector('iframe') as HTMLIFrameElement | null;
    const doc = frame?.contentDocument ?? null;
    const box = doc?.getElementById('query-input1') as HTMLTextAreaElement | null;
    const dynamic = doc?.getElementById('dynamic-input') as HTMLTextAreaElement | null;
    const blankEmptyInput = Boolean(dynamic && dynamic.classList.contains('empty-query-input')
        && dynamic.value.trim() === '');
    return {
        badge: li.querySelector('[data-part="badge"]')?.textContent ?? '',
        title: (li.querySelector('[data-part="title"]') as HTMLInputElement | null)?.value ?? '',
        query: box ? box.value : null,
        openScopeEdit: Boolean(dynamic) && !blankEmptyInput,
    };
}));

// The items in the link (infra/url-state.js): after the #, items=<one JSON array, compressed with LZString>, each item
// an array of [name, text] pairs with its query and querytitle as plain text. Older links (the first one opened can
// be one): <position, 9 digits>iframequery in the query string, each an item's EDITOR query string compressed with
// LZString, with its own query and querytitle compressed again.
const itemsInLink = extract((state) => {
    const lz = (state.window as any).LZString;
    if (!lz) {
        return [];
    }
    const decompress = (value: string | null) => (value && lz.decompressFromEncodedURIComponent(value)) || '';
    const url = new URL(state.window.location.href);
    const items = new URLSearchParams(url.hash.replace(/^#/, '')).get('items');
    if (items !== null) {
        try {
            const list = JSON.parse(decompress(items));
            return (Array.isArray(list) ? list : []).map((pairs: [string, string][]) => {
                const item = new Map(Array.isArray(pairs) ? pairs : []);
                return {query: String(item.get('query') ?? ''), title: String(item.get('querytitle') ?? '')};
            });
        } catch (error) {
            return [];
        }
    }
    const params = [...url.searchParams]
        .filter(([key]) => /^[0-9]{9}iframequery$/.test(key))
        .sort(([a], [b]) => a.localeCompare(b));
    return params.map(([, value]) => {
        const item = new URLSearchParams(decompress(value).replace(/^&/, ''));
        return {query: decompress(item.get('query')), title: decompress(item.get('querytitle'))};
    });
});

// --- Properties ---

// Only one scope edit is open in the whole WORKSPACE (workspace-one-scope-edit).
export const atMostOneScopeEdit = always(
    () => itemsOnPage.current.filter((item) => item.openScopeEdit).length <= 1,
);

// The list never becomes empty: removing the last item leaves one.
export const alwaysAnItem = always(() => !onWorkspace.current || itemsOnPage.current.length >= 1);

// The badges number the items 1, 2, 3, ... in the order of the list.
export const badgesNumberTheItems = always(
    () => itemsOnPage.current.every((item, position) => item.badge === String(position + 1)),
);

// The link keeps up with the list: once things settle, it holds every item, in order, with the query its EDITOR
// shows and the title in its card header. Whitespace at the ends is ignored.
const same = (a: string, b: string) => a.trim() === b.trim();
export const linkFollowsItems = always(
    eventually(() => {
        if (!onWorkspace.current) {
            return true;
        }
        const onPage = itemsOnPage.current;
        const inLink = itemsInLink.current;
        return onPage.length === inLink.length && onPage.every((item, position) =>
            item.query !== null
            && same(item.query, inLink[position].query)
            && same(item.title, inLink[position].title));
    // 15 seconds: after a reload with many items Bombadil can record no state for 7 seconds, and its last state is
    // from before the WORKSPACE wrote its link. A link that is lost stays wrong, so it is still found.
    }).within(15, 'seconds'),
);

// --- Actions ---

// Typing goes to whatever has the focus, also a field inside an item. Bombadil's default typing only types when a
// field of the top page has it, not an iframe. Pieces of a search query: terms, operators, brackets, quotes and
// field tags. Only straight quotes: curly quotes make the EDITOR show an alert.
const focusInItem = extract((state) => state.document.activeElement?.tagName === 'IFRAME');

const typeInItem = actions(() => (focusInItem.current
    ? weighted([
        [4, {TypeText: {text: {Regexp: '([a-z]{1,8}|AND|OR|NOT|\\(|\\)|"|\\[tiab\\]|\\[mh\\]|\\*| ){1,4}'}}}],
        [1, {PressKey: {code: 13}}], // Enter: confirms a scope edit
        [1, {PressKey: {code: 27}}], // Escape
        [1, {PressKey: {code: 8}}], // Backspace
    ]).generate()
    : []));

// Clicks on the parts of the items' visualisations, which start scope edits. Bombadil's default clicks only reach
// links, buttons and fields.
const visualisationPoints = extract((state) => {
    const points = new ClickablePoints(new Viewport(state.window));
    const found = [];
    for (const frame of state.document.querySelectorAll('#item-list iframe')) {
        const target = (frame as HTMLIFrameElement).contentDocument?.getElementById('medsyntax-target1');
        if (!target) {
            continue;
        }
        const frameWindow = (frame as HTMLIFrameElement).contentWindow as Window;
        for (const element of queryAll(target, '*')) {
            if (element.closest('.dynamic-input') || !isVisible(frameWindow, element)) {
                continue;
            }
            const point = points.get(element);
            if (point) {
                found.push({fingerprint: getFingerprint(element), point});
            }
        }
    }
    return found;
});

const clickVisualisation = actions(() => visualisationPoints.current.map(({fingerprint, point}) => ({
    Click: {fingerprint, point},
})));

export const workspaceActions = weighted([
    [3, defaultActions],
    [3, typeInItem],
    [2, clickVisualisation],
]);
