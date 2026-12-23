// Bombadil spec for the EDITOR opened directly (site/index.html, without ws).
// Bombadil explores the page with random clicks, typing, Back, Forward and Reload, and checks these properties in
// every state it reaches. Run it with `npm run bombadil` while `npm start` serves the site.

import {always, extract, next, type Formula} from '@antithesishq/bombadil';
import {actions, getFingerprint, registerCustomAction, weighted, type State} from '@antithesishq/bombadil/browser';
import {defaultActions} from '@antithesishq/bombadil/browser/defaults';
// Available at runtime, but not in the package's type exports
// @ts-ignore
import {noResourceLeak} from '@antithesishq/bombadil/browser/extras/resources';
// Bombadil's own helpers for its default clicks; available at runtime, but not in the package's type exports
// @ts-ignore
import {ClickablePoints, Viewport, isVisible, queryAll} from '@antithesishq/bombadil/browser/dom';
import {oldEditorLinks, openOldLink, openOldLinkName, pastedQuery, queryFragment, wellFormedQuery} from './generators.ts';
import {catchesUp, editorBound, lastActionNavigates} from './liveness.ts';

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
const textInLink = (state: State, name: string) => {
    // After the # when it holds the state, else in the query string (older links; the start-up moves it after the #).
    // The same rule as stateInLink in site/scripts/editor/link-state.js.
    const url = new URL(state.window.location.href);
    const hash = url.hash.slice(1);
    const compressed = new URLSearchParams(/(^|&)query(title)?(=|&|$)/.test(hash) ? hash : url.search).get(name);
    const lz = (state.window as any).LZString;
    if (!compressed || !lz) {
        return '';
    }
    return lz.decompressFromEncodedURIComponent(compressed) || '';
};
const linkQuery = extract((state) => textInLink(state, 'query'));

// The title field and the title in the link
const titleField = extract((state) =>
    (state.document.getElementById('query-title1') as HTMLInputElement | null)?.value ?? '');
const linkTitle = extract((state) => textInLink(state, 'querytitle'));

// The last action was Escape
const lastActionIsEscape = extract((state) => {
    const action = state.lastAction as {PressKey?: {code: number}} | null;
    return typeof action === 'object' && action !== null && action.PressKey?.code === 27;
});

// The history: whether the last action was Back or Forward, and whether there is a page to go Forward to
const historyStep = extract((state) => ({
    back: state.lastAction === 'Back',
    forward: state.lastAction === 'Forward',
    canGoForward: state.navigationHistory.forward.length > 0,
}));

// The open scope edit: the text of the visualisation before and after its input, what the input holds, and whether the
// focus is in it. null when none is open.
const openEdit = extract((state) => {
    const target = state.document.getElementById('medsyntax-target1');
    const input = target?.querySelector('.dynamic-input') as HTMLTextAreaElement | null;
    if (!target || !input) {
        return null;
    }
    const range = state.document.createRange();
    range.selectNodeContents(target);
    range.setEndBefore(input);
    const before = range.toString();
    range.selectNodeContents(target);
    range.setStartAfter(input);
    return {before, value: input.value, after: range.toString(), focused: state.document.activeElement === input};
});
// The last action was Enter
const lastActionIsEnter = extract((state) => {
    const action = state.lastAction as {PressKey?: {code: number}} | null;
    return typeof action === 'object' && action !== null && action.PressKey?.code === 13;
});

// What the visualisation shows, without spaces; null while a scope edit is open (its input isn't text)
const visualisationText = extract((state) => {
    const target = state.document.getElementById('medsyntax-target1');
    if (!target || target.querySelector('.dynamic-input')) {
        return null;
    }
    return (target.textContent ?? '').replace(/\s+/g, '');
});

// Which of the bracket and quote warnings show (#warning-<key>)
const structureKeys = ['bracket-open', 'bracket-close', 'square-bracket-open', 'square-bracket-close', 'quotes'];
const shownStructureWarnings = extract((state) => structureKeys.filter((key) => {
    const warning = state.document.getElementById('warning-' + key) as HTMLElement | null;
    return Boolean(warning) && !warning!.hidden;
}));

// The bracket and quote warnings a query should give, worked out here from its text: a structural sign, not the
// rules of core/rules/. Only for a query with straight double quotes at most (brackets inside quotes are text, so
// a query with quotes is checked for its quotes only); null when it can't say.
function expectedStructureWarnings(query: string): string[] | null {
    if (/[\u2018\u2019\u201a\u201b\u201c\u201d\u201e\u201f'`\u00b4]/.test(query)) {
        return null;
    }
    const quotes = (query.match(/"/g) ?? []).length;
    if (quotes > 0) {
        return quotes % 2 === 1 && !/[()[\]]/.test(query) ? ['quotes'] : null;
    }
    const count = (character: string) => query.split(character).length - 1;
    const expected: string[] = [];
    const kinds = [['(', ')', 'bracket'], ['[', ']', 'square-bracket']];
    for (const [open, close, prefix] of kinds) {
        if (count(open) > count(close)) {
            expected.push(prefix + '-open');
        } else if (count(open) < count(close)) {
            expected.push(prefix + '-close');
        }
    }
    if (expected.length === 0) {
        // Balanced: no warning, if they are also in the right order; else it can't say which.
        const stack: string[] = [];
        for (const character of query) {
            if (character === '(' || character === '[') {
                stack.push(character);
            } else if (character === ')' || character === ']') {
                if (stack.pop() !== (character === ')' ? '(' : '[')) {
                    return null;
                }
            }
        }
    }
    return expected;
}

// --- Properties ---

// Only one scope edit can be open at a time.
export const atMostOneScopeEdit = always(() => openScopeEdits.current <= 1);

// The link keeps up with the query box: once the typing stops, the link holds what the box shows (the standalone
// host writes it after a 200 ms pause). Whitespace at the ends is ignored.
export const linkFollowsQuery = catchesUp(() => !onEditor.current
    || (queryBox.current ?? '').trim() === linkQuery.current.trim(), editorBound);

// The link keeps up with the title in the same way, also after Back and Forward.
export const linkFollowsTitle = catchesUp(() => !onEditor.current
    || titleField.current.trim() === linkTitle.current.trim(), editorBound);

// An open scope edit changes nothing yet: the query box keeps its text while the edit stays open, and after Escape.
// Spaces aside: the clean-up can change them. Not after Back, Forward or Reload, which show another query.
export const openEditChangesNothing = always(() => {
    if (openScopeEdits.current === 0) {
        return true;
    }
    const before = (queryBox.current ?? '').replace(/\s+/g, '');
    return next(() => lastActionNavigates.current || !(openScopeEdits.current > 0 || lastActionIsEscape.current)
        || (queryBox.current ?? '').replace(/\s+/g, '') === before);
});

// Enter in a scope edit changes the part that was edited, and nothing else: the query is what stood before the edit, the
// text in it and what stood after it. Spaces aside, and all quotes alike: the clean-up makes them straight. An edit that
// stays open (its brackets or quotes are wrong) is for openEditChangesNothing.
const plain = (text: string) => text.replace(/[\s\u200b\ufeff]+/g, '')
    .replace(/[\u2018-\u201f\u2032\u2033\u00ab\u00bb`\u00b4'"]+/g, '"');
export const acceptedEditChangesOnlyItsPart = always(() => {
    const edit = openEdit.current;
    if (edit === null || !edit.focused) {
        return true;
    }
    const expected = plain(edit.before + edit.value + edit.after);
    return next(() => !lastActionIsEnter.current || openScopeEdits.current > 0
        || plain(queryBox.current ?? '') === expected);
});

// Back and then Forward gives the same query and title again, and Back itself keeps the page to go Forward to. Read from
// the link; linkFollowsQuery and linkFollowsTitle check that the page shows the same. Only when the link was right
// before it: Back during the pause in typing drops what isn't in the link yet.
const inLink = () => JSON.stringify([linkQuery.current.trim(), linkTitle.current.trim()]);
export const forwardUndoesBack = always(() => {
    if (!onEditor.current || (queryBox.current ?? '').trim() !== linkQuery.current.trim()
        || titleField.current.trim() !== linkTitle.current.trim()) {
        return true;
    }
    const before = inLink();
    return next((): Formula | boolean => !historyStep.current.back || (historyStep.current.canGoForward
        && next(() => !historyStep.current.forward || inLink() === before)));
});

// The visualisation catches up with the query box (syntaxCheck runs on input and keyup; Bombadil's typing fires input only): the same text, spaces aside.
export const visualisationFollowsQuery = catchesUp(() => !onEditor.current || visualisationText.current === null
    || visualisationText.current === (queryBox.current ?? '').replace(/\s+/g, ''), editorBound);

// The bracket and quote warnings catch up with the query: the ones its text calls for, and no others of them.
export const warningsFollowQuery = catchesUp(() => {
    if (!onEditor.current || visualisationText.current === null) {
        return true;
    }
    const expected = expectedStructureWarnings(queryBox.current ?? '');
    return expected === null || [...expected].sort().join() === [...shownStructureWarnings.current].sort().join();
}, editorBound);

// Memory doesn't keep growing (Bombadil's own check): page nodes and event listeners, over 30 s. They include what the
// browser hasn't cleaned up yet: every key renders the query again. In a single run of 100 s they grew by at most 6,600
// and 2,700, so a leak at nearly every action is seen, not a small one.
export const nodesDontLeak = noResourceLeak({metric: 'dom_nodes', growthLimit: 33_000, windowMillis: 30_000});
export const listenersDontLeak = noResourceLeak({metric: 'js_event_listeners', growthLimit: 14_000, windowMillis: 30_000});

// --- Actions ---

// Puts the focus in the query box, so the typing below goes there.
const focusQueryBox = registerCustomAction('focusQueryBox', async (document) => {
    (document.getElementById('query-input1') as HTMLTextAreaElement | null)?.focus();
});

const type = (pattern: string) => ({TypeText: {text: {Regexp: pattern}}});
const typeQuery = actions(() => (onEditor.current ? [focusQueryBox(), type(queryFragment)] : []));

// A whole query without mistakes in place of the one there is, in two actions: select it, then type over it. The pieces
// above only make a query longer, and nearly always break it, and then no scope edit can start.
const selectQuery = registerCustomAction('selectQuery', async (document) => {
    const box = document.getElementById('query-input1') as HTMLTextAreaElement | null;
    box?.focus();
    box?.select();
});
const wholeQueryIsSelected = extract((state) => {
    const box = state.document.getElementById('query-input1') as HTMLTextAreaElement | null;
    return box !== null && state.document.activeElement === box && box.selectionStart === 0
        && box.selectionEnd === box.value.length;
});
const replaceQuery = actions(() => (onEditor.current && !wholeQueryIsSelected.current ? [selectQuery()] : []));
const typeOverQuery = actions(() => (onEditor.current && wholeQueryIsSelected.current
    ? weighted([[4, type(wellFormedQuery)], [1, type(pastedQuery)]]).generate() : []));

// An older link, opened from a bookmark. Not during a scope edit, to give those time.
const openLink = registerCustomAction(openOldLinkName, openOldLink);
const openOldLinks = actions(() => (onEditor.current && openScopeEdits.current === 0
    ? oldEditorLinks.map((link) => openLink(link)) : []));

// Forward right after Back: any other action first changes the query, and then there is no Forward any more.
const forwardAfterBack = actions(() => (historyStep.current.back && historyStep.current.canGoForward ? ['Forward'] : []));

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

// In an open scope edit: Enter accepts it, Escape does nothing, Backspace changes it, and text pasted into it.
const keysInScopeEdit = actions(() => (openScopeEdits.current > 0
    ? [...[13, 27, 8].map((code) => ({PressKey: {code}})), type(pastedQuery)] : []));

export const editorActions = weighted([
    [30, defaultActions],
    [20, typeQuery],
    [10, replaceQuery],
    [120, typeOverQuery],
    [20, clickVisualisation],
    [10, keysInScopeEdit],
    [2, openOldLinks],
    [60, forwardAfterBack],
]);
