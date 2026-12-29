// Bombadil spec for the WORKSPACE (site/workspace/index.html) and its items, the EDITORs in its iframes.
// Bombadil explores the page with random clicks, typing, Back, Forward and Reload, and checks these properties in
// every state it reaches. Run it with `npm run bombadil-workspace` while `npm start` serves the site.

import {always, extract, next, type Formula} from '@antithesishq/bombadil';
import {actions, getFingerprint, registerCustomAction, weighted} from '@antithesishq/bombadil/browser';
import {defaultActions} from '@antithesishq/bombadil/browser/defaults';
// Available at runtime, but not in the package's type exports
// @ts-ignore
import {noResourceLeak} from '@antithesishq/bombadil/browser/extras/resources';
// Bombadil's own helpers for its default clicks; available at runtime, but not in the package's type exports
// @ts-ignore
import {ClickablePoints, Viewport, isVisible, queryAll} from '@antithesishq/bombadil/browser/dom';
import {MedsyntaxTimingMarks} from '../site/scripts/infra/timing-marks.js';
import {exportFileName, exportFormats} from '../site/scripts/workspace/workspace-file.js';
import {itemQueryFragment, oldWorkspaceLinks, openOldLink, openOldLinkName, pastedQuery, wellFormedItemQuery} from './generators.ts';
import {catchesUp, catchesUpWith, itemReadyBound, staysRight, workspaceBound} from './liveness.ts';

// No uncaught exceptions, unhandled rejections, console errors or HTTP error codes.
export * from '@antithesishq/bombadil/browser/defaults/properties';

// --- What the properties look at ---

// The WORKSPACE's own page, not another page of the site that exploration reached
const onWorkspace = extract((state) => state.document.getElementById('item-list') !== null);

// '#e6194b' as the browser writes a colour in a style: 'rgb(230, 25, 75)'
function rgb(hex: string) {
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
    return match ? `rgb(${match.slice(1).map((part) => parseInt(part, 16)).join(', ')})` : hex.trim();
}

// Per item, in the order of the list: its badge, its title field, and what its EDITOR shows (null while its page
// isn't there or hasn't started). An open scope edit is the dynamic input, except the blank input of an empty item
// (as hasOpenScopeEdit in editor/main.js).
//  - loading: the WORKSPACE is loading it (a start of itemReady in its timeline, infra/timing-marks.js); ready: its
//    EDITOR offered its direct calls and the WORKSPACE has finished loading it; failed, missing: what the card shows
//  - page: when the document in its iframe started (performance.timeOrigin): a new one for every load
//  - cardColor, itemColor: --item-color of the card and inside the item; itemTheme: the item's data-theme
//  - treeLabel: the item's label (editor/item.js: its title, or Query <number>)
//  - database: the database the item checks against (#warnings-database); visualisation: its text without spaces,
//    null during a scope edit
//  - references: the reference chips in the visualisation: the number, and the colour of the chip drawn over it;
//    referencesWarning: whether the warning about them shows under the query
//  - copyFull: whether its Copy full query button shows, and whether it is on
//  - collapsed; frameHeight: how high its iframe is, contentHeight: how high the page in it is
const itemsOnPage = extract((state) => [...state.document.querySelectorAll('#item-list > li.item')].map((li) => {
    const frame = li.querySelector('iframe') as HTMLIFrameElement | null;
    const doc = frame?.contentDocument ?? null;
    const box = doc?.getElementById('query-input1') as HTMLTextAreaElement | null;
    const dynamic = doc?.getElementById('dynamic-input') as HTMLTextAreaElement | null;
    const blankEmptyInput = Boolean(dynamic && dynamic.classList.contains('empty-query-input')
        && dynamic.value.trim() === '');
    const element = li as HTMLElement;
    const id = element.id.replace('li_item_', '');
    const loading = state.window.performance
        .getEntriesByName(MedsyntaxTimingMarks.startPrefix + 'itemReady:' + id, 'mark').length > 0;
    const offered = Boolean((frame?.contentWindow as any)?.medsyntaxItemCalls);
    const target = doc?.getElementById('medsyntax-target1') ?? null;
    const drawn = [...(doc?.querySelectorAll('#item-refs .drawn-ref') ?? [])] as HTMLElement[];
    return {
        id,
        page: (frame?.contentWindow as Window | null)?.performance?.timeOrigin ?? null,
        badge: li.querySelector('[data-part="badge"]')?.textContent ?? '',
        title: (li.querySelector('[data-part="title"]') as HTMLInputElement | null)?.value ?? '',
        query: box ? box.value : null,
        openScopeEdit: Boolean(dynamic) && !blankEmptyInput,
        loading,
        ready: offered && !loading,
        failed: element.dataset.loading === 'failed',
        missing: element.classList.contains('is-missing'),
        cardColor: element.style.getPropertyValue('--item-color').trim(),
        itemColor: doc?.documentElement?.style.getPropertyValue('--item-color').trim() ?? '',
        itemTheme: doc?.documentElement?.dataset.theme ?? '',
        treeLabel: doc?.getElementById('item-tree')?.getAttribute('aria-label') ?? null,
        database: (doc?.getElementById('warnings-database') as HTMLElement | null)?.dataset.database ?? null,
        visualisation: !target || target.querySelector('.dynamic-input') ? null
            : (target.textContent ?? '').replace(/\s+/g, ''),
        references: [...(target?.querySelectorAll('.item-ref') ?? [])].map((chip, position) => ({
            key: Number((chip as HTMLElement).dataset.key),
            problem: chip.classList.contains('has-problem'),
            color: drawn[position]?.style.backgroundColor ?? '',
        })),
        referencesWarning: Boolean(doc?.querySelector('#warning-references:not([hidden])')),
        copyFull: ((button) => ({shown: Boolean(button && !button.hidden), on: Boolean(button && !button.disabled)}))(
            li.querySelector('[data-part="copy-full"]') as HTMLButtonElement | null),
        collapsed: element.classList.contains('is-collapsed'),
        frameHeight: frame?.clientHeight ?? 0,
        contentHeight: doc?.body?.getBoundingClientRect().height ?? 0,
    };
}));

// The WORKSPACE's colour theme (currentTheme of workspace/color-mode.js, a classic script) and database choice
const workspaceTheme = extract((state) => {
    const currentTheme = (state.window as any).currentTheme;
    return typeof currentTheme === 'function' ? String(currentTheme()) : null;
});
const chosenDatabase = extract((state) =>
    (state.document.getElementById('database-choice') as HTMLSelectElement | null)?.value ?? null);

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

// The rest of the link: the database ('' for none) and the view ('minimal' for rows; anything else is cards). Older
// links have them in the query string.
const choicesInLink = extract((state) => {
    const url = new URL(state.window.location.href);
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    return {
        database: hash.get('db') ?? url.searchParams.get('db') ?? '',
        rows: (hash.get('view') ?? url.searchParams.get('view')) === 'minimal',
    };
});
// The Cards/Rows switch, and the view the page shows
const view = extract((state) => ({
    rowsChosen: Boolean((state.document.querySelector('input[name="view-mode"][value="minimal"]') as
        HTMLInputElement | null)?.checked),
    rowsShown: state.document.documentElement.dataset.view === 'minimal',
}));

// The page itself: when it started (a new one after every load), and how much wider than the window it is
const page = extract((state) => ({
    started: state.window.performance.timeOrigin,
    tooWide: state.document.documentElement.scrollWidth - state.document.documentElement.clientWidth,
}));

// What has the focus on the top page (IFRAME for anything in an item), or null when nothing has: then Tab starts at
// the top of the page again.
const focused = extract((state) => {
    const element = state.document.activeElement as HTMLElement | null;
    return !element || element === state.document.body || element === state.document.documentElement ? null
        : {tag: element.tagName, id: element.id, part: element.dataset.part ?? '', inDialog: element.closest('dialog') !== null};
});

// The WORKSPACE's dialogs (workspace/import-export.js, wip-notice.js, unfinished-edit.js): which are open, and what
// the export dialog shows. exportFormat is the checked format; nameIsBlank: the file name it would export to is empty.
const dialogs = extract((state) => {
    const open = [...state.document.querySelectorAll('dialog[open]')].map((dialog) => dialog.id);
    const exportDialog = state.document.getElementById('export-dialog');
    const format = (exportDialog?.querySelector('input[name="export-format"]:checked') as HTMLInputElement | null)?.value
        ?? null;
    const name = (state.document.getElementById('export-file-name') as HTMLInputElement | null)?.value ?? '';
    return {
        open,
        exportCount: Number(state.document.getElementById('export-count')?.dataset.count ?? -1),
        exportFormat: format,
        nameIsBlank: format === null || !(format in exportFormats)
            || exportFileName(name, format as keyof typeof exportFormats) === '',
        exportDisabled: Boolean((state.document.getElementById('export-confirm') as HTMLButtonElement | null)?.disabled),
        extension: state.document.getElementById('export-extension')?.textContent ?? '',
    };
});
const isOpen = (id: string) => dialogs.current.open.includes(id);
const importOrExportIsOpen = () => isOpen('export-dialog') || isOpen('import-dialog');

// The key code of the last action, or null when it was no key
const lastKey = extract((state) => {
    const action = state.lastAction as {PressKey?: {code: number}} | null;
    return typeof action === 'object' && action !== null ? action.PressKey?.code ?? null : null;
});
const lastActionIsReload = extract((state) => state.lastAction === 'Reload');
const enter = 13, space = 32, escape = 27, tab = 9, arrows = [37, 38, 39, 40], t = 84;
const digits = [49, 50, 51, 52, 53, 54, 55, 56, 57]; // 1 to 9

// The Undo button, while it shows, and whether the last action clicked it
const undoButton = extract((state) => {
    const button = state.document.getElementById('undo-button');
    const point = button && isVisible(state.window, button)
        ? new ClickablePoints(new Viewport(state.window)).get(button) : null;
    return point ? {fingerprint: getFingerprint(button!), point} : null;
});
const undoShows = extract((state) => state.document.getElementById('undo-toast')?.hidden === false);
const lastActionIsUndo = extract((state) => {
    const action = state.lastAction as {Click?: {fingerprint: {id: string | null}}} | null;
    return typeof action === 'object' && action?.Click?.fingerprint.id === 'undo-button';
});

// What the WORKSPACE tells a screen reader (its status region)
const announced = extract((state) => state.document.getElementById('workspace-status')?.textContent ?? '');
// The last action's click on a Move up or Move down button: its direction, or null
const lastMove = extract((state) => {
    const action = state.lastAction as {Click?: {fingerprint: {accessibleName?: string | null}}} | null;
    const name = typeof action === 'object' ? action?.Click?.fingerprint.accessibleName ?? '' : '';
    return /^Move up /.test(name) ? 'up' : /^Move down /.test(name) ? 'down' : null;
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
// shows and the title in its card header. Whitespace at the ends is ignored. An item that the WORKSPACE is still
// loading can't be compared yet, so it counts as right: Bombadil's interception of script requests can keep items
// loading for 10 seconds and more (liveness.ts), most of all with browsers in parallel (npm run
// bombadil-fuzz-workspace). itemsGetReady catches an item that never gets ready, and a lost link shows once it has.
const same = (a: string, b: string) => a.trim() === b.trim();
const linkHoldsTheItems = () => {
    if (!onWorkspace.current) {
        return true;
    }
    const onPage = itemsOnPage.current;
    const inLink = itemsInLink.current;
    return onPage.length === inLink.length && onPage.every((item, position) => item.loading || (
        item.query !== null
        && same(item.query, inLink[position].query)
        && same(item.title, inLink[position].title)));
};
export const linkFollowsItems = catchesUp(linkHoldsTheItems, workspaceBound);

// The link holds the chosen database, and the chosen view, which is also the one that shows.
export const linkFollowsDatabase = catchesUp(() => chosenDatabase.current === null
    || choicesInLink.current.database === chosenDatabase.current, workspaceBound);
export const linkFollowsView = catchesUp(() => !onWorkspace.current
    || (choicesInLink.current.rows === view.current.rowsChosen && view.current.rowsShown === view.current.rowsChosen),
workspaceBound);

// A reload keeps the work: when the link was right before it, the list has the same titles and queries in the same
// order in the first state in which it is back. The queries are read from the link, because the items are still
// loading. Clear items are dropped on load, on purpose; the references are then renumbered, so their numbers aren't
// compared. Their marker never is: loading renumbers every time, also when no item is dropped, and renumbering writes
// references in the chosen database's form (references.js), so a #5 typed while Ovid is chosen comes back as 5.
// Spaces aside: a query is cleaned up when it is shown.
const withoutSpaces = (text: string) => text.replace(/\s+/g, '');
// A word of its own that may be a reference, in any database's form (#3, 3, S3, with ? when missing, or #?)
const referenceLikeRe = /(^|[\s()])(?:#|S)?([0-9]+\??|\?)(?=$|[\s(),;])/g;
// The query with every reference written as #3, whatever the database's form, with its number (or 0)
const inOneForm = (query: string, numbersCount = true) =>
    query.replace(referenceLikeRe, numbersCount ? '$1#$2' : '$1#0');
const theWork = (numbersCount: boolean) => itemsInLink.current
    .filter(({query, title}) => query.trim() !== '' || title.trim() !== '')
    .map(({query, title}) => withoutSpaces(title) + ': ' + withoutSpaces(inOneForm(query, numbersCount)));
function listIsBackWith(before: string[], numbersCount: boolean): Formula | boolean {
    if (itemsOnPage.current.length === 0) {
        return next(() => listIsBackWith(before, numbersCount));
    }
    const titles = itemsOnPage.current.map((item) => withoutSpaces(item.title));
    const now = theWork(numbersCount);
    return JSON.stringify(now) === JSON.stringify(before) && titles.length === Math.max(1, before.length)
        && before.every((item, position) => item.startsWith(titles[position] + ': '));
}
export const reloadKeepsTheWork = always(() => {
    if (!onWorkspace.current || itemsOnPage.current.length === 0 || !linkHoldsTheItems()) {
        return true;
    }
    const numbersCount = theWork(true).length === itemsInLink.current.length;
    const before = theWork(numbersCount);
    return next(() => !lastActionIsReload.current || listIsBackWith(before, numbersCount));
});

// Undo right after Remove gives the same list back: titles, queries and their references, in the same order. Only when
// the link was right before it. A reference that was already missing (#3?) has lost its number for good (#?). Nor is
// the marker of a reference compared: the renumbering of Remove writes the database's form (a #9 typed while Ovid is
// chosen becomes 9), and Undo gives back only the number. While Undo still shows, its click waits for the dialog about
// an unfinished edit.
// Not with an open edit before it: then accepting that edit in the dialog changes a query and removes one at once.
// Nor while an item is loading: linkHoldsTheItems counts it as right, but the link can still hold the query it had
// before Clear, which waits until the item has loaded (clearItem in workspace.js).
const listIsSettled = () => linkHoldsTheItems() && !itemsOnPage.current.some((item) => item.openScopeEdit || item.loading);
const listInLink = () => JSON.stringify(itemsInLink.current.map(({query, title}) =>
    [withoutSpaces(title), withoutSpaces(inOneForm(query)).replace(/[0-9]*\?/g, '?')]));
export const undoRestoresTheList = always(() => {
    const ids = itemsOnPage.current.map((item) => item.id);
    if (!onWorkspace.current || ids.length < 2 || !listIsSettled()) {
        return true;
    }
    const before = listInLink();
    return next(() => {
        const now = itemsOnPage.current.map((item) => item.id);
        const oneWasRemoved = undoShows.current && now.length === ids.length - 1 && now.every((id) => ids.includes(id));
        return !oneWasRemoved || next(() => !lastActionIsUndo.current || undoShows.current || listInLink() === before);
    });
});

// Where two neighbours changed places since before (ids, in order), from 0, or -1 when something else changed.
function swappedAt(before: string[], now: string[]) {
    const at = before.findIndex((id, position) => id !== now[position]);
    const swapped = [...before];
    if (at >= 0 && at + 1 < before.length) {
        [swapped[at], swapped[at + 1]] = [before[at + 1], before[at]];
    }
    return at >= 0 && swapped.join() === now.join() ? at : -1;
}

// Moving a query up and then down again, or the other way round, gives the same list back. Only when the link was right
// before it, and not with an open edit or while an item is loading, as above.
export const movingBackRestoresTheList = always(() => {
    const ids = itemsOnPage.current.map((item) => item.id);
    if (!onWorkspace.current || !listIsSettled()) {
        return true;
    }
    const before = listInLink();
    return next(() => lastMove.current === null || swappedAt(ids, itemsOnPage.current.map((item) => item.id)) < 0
        || next(() => lastMove.current === null || ids.join() !== itemsOnPage.current.map((item) => item.id).join()
            || listInLink() === before));
});

// A screen reader hears what a button did to the list: removed, restored or moved, with the right number.
export const listChangesAreAnnounced = always(() => {
    const ids = itemsOnPage.current.map((item) => item.id);
    const {started} = page.current;
    const undoShowed = undoShows.current;
    if (!onWorkspace.current || ids.length === 0) {
        return true;
    }
    return next(() => {
        const now = itemsOnPage.current.map((item) => item.id);
        if (page.current.started !== started) {
            return true;
        }
        if (undoShows.current && now.length === ids.length - 1 && now.every((id) => ids.includes(id))) {
            const position = ids.findIndex((id) => !now.includes(id));
            return announced.current === `Query ${position + 1} removed. Undo is available.`;
        }
        if (undoShowed && !undoShows.current && lastActionIsUndo.current && now.length === ids.length + 1) {
            const position = now.findIndex((id) => !ids.includes(id));
            return announced.current === `Query ${position + 1} restored`;
        }
        const at = lastMove.current === null ? -1 : swappedAt(ids, now);
        return at < 0 || announced.current === 'Moved to position ' + (lastMove.current === 'up' ? at + 1 : at + 2);
    });
});

// An open scope edit changes nothing yet: the item's query box keeps its text while the edit stays open, and after
// Escape. Spaces aside, as above. Another database rewrites the references, also during an edit.
export const openEditChangesNothing = always(() => {
    const before = itemsOnPage.current.filter((item) => item.openScopeEdit)
        .map(({id, page, query}) => ({id, page, query: withoutSpaces(query ?? '')}));
    const database = chosenDatabase.current;
    return before.length === 0 || next(() => chosenDatabase.current !== database || before.every(({id, page, query}) => {
        const item = itemsOnPage.current.find((now) => now.id === id && now.page === page);
        return !item || !(item.openScopeEdit || lastKey.current === escape)
            || withoutSpaces(item.query ?? '') === query;
    }));
});

// --- Loading and the view catching up (liveness.ts) ---

const readyItems = () => itemsOnPage.current.map((item, position) => ({item, position}))
    .filter(({item}) => item.ready);

// Every load of an item ends: it gets ready, or the card says it didn't load (its own limit is 20 s,
// workspace/item-loading.js). Per load, not for all items at once: Moving, adding and duplicating items, and a database
// change that rewrites the references of an item that isn't ready, load items again, so under fuzz (an action every
// 0.2 s, a load of 7 to 10 s) there may be no moment with every item ready, while no item is stuck. A load that is
// replaced by a new one (another page in the iframe) or an item that is removed needs no more waiting.
const isSettled = (item: {ready: boolean, failed: boolean}) => item.ready || item.failed;
export const itemsGetReady = catchesUpWith(() => {
    const loads = itemsOnPage.current.filter((item) => !isSettled(item)).map(({id, page}) => ({id, page}));
    return loads.length === 0 ? null : () => loads.every(({id, page}) => {
        const item = itemsOnPage.current.find((now) => now.id === id);
        return !item || isSettled(item) || item.page !== page;
    });
}, itemReadyBound);

// Against the dev server, which has every file, no card fails to load and no item's page is gone.
export const noItemFailsOnHealthyServer = always(() => itemsOnPage.current.every((item) => !item.failed && !item.missing));

// An item that isn't ready is one the WORKSPACE is loading (again, on purpose: a move, a repair, a database change),
// or one that failed: a ready item never drops back to not ready by itself (an iframe that navigates or reloads).
export const readyItemStaysReady = always(() => itemsOnPage.current.every((item) =>
    item.ready || item.loading || item.failed || item.missing));

// Each ready item looks like its card: its colour, its theme, and its label (its title, or Query <number>).
const itemsLookLikeTheirCards = () => readyItems().every(({item, position}) =>
    item.itemColor === item.cardColor
    && (workspaceTheme.current === null || item.itemTheme === workspaceTheme.current)
    && (item.treeLabel === null || item.treeLabel === (item.title.trim() || 'Query ' + (position + 1))));
export const itemLooksLikeItsCard = catchesUp(itemsLookLikeTheirCards, workspaceBound);

// Each reference chip without a problem has the colour of the card it refers to, and that card is there.
const referencesMatchTheirItems = () => readyItems().every(({item}) => item.references.every((chip) => {
    if (chip.problem) {
        return true;
    }
    const card = itemsOnPage.current[chip.key - 1];
    return Boolean(card) && chip.color === rgb(card.cardColor);
}));
export const referencesFollowTheirItems = catchesUp(referencesMatchTheirItems, workspaceBound);

// A chip shows a problem only for a reason, and then the warning under the query says which. Worked out here from the
// text, not with references.js: a reference to another item that is there, with a query of plain words (no brackets,
// quotes or numbers, so nothing can be wrong with it), has no problem. Of the keys only plain numbers: #1 in Ovid or
// EBSCO, and #1? for a removed item, always have one (their key is no number: NaN).
export const referenceProblemsHaveAReason = catchesUp(() => readyItems().every(({item, position}) => {
    const problems = item.references.filter((chip) => chip.problem);
    return (problems.length === 0 || item.referencesWarning) && problems.every((chip) => {
        const other = itemsOnPage.current[chip.key - 1];
        return !other || chip.key === position + 1 || !other.ready || !other.query?.trim()
            || /[()[\]"'0-9#?]/.test(other.query);
    });
}), workspaceBound);

// Copy full query shows for a query with references, is off when one of them has a problem, and works when nothing is
// wrong: no problem, no warning (too long), and its own brackets and quotes right, worked out here from the text: null
// when it can't say. Not during a scope edit, which hides chips.
function looksBalanced(query: string) {
    if (/['\\\u2018-\u201f]/.test(query)) {
        return null;
    }
    let left = query.replace(/"[^"]*"/g, '').replace(/[^()[\]"]/g, '');
    for (let before = ''; before !== left;) {
        before = left;
        left = left.replace(/\(\)|\[\]/g, '');
    }
    return left === '';
}
export const copyFullQueryWorksWhenItCan = catchesUp(() => readyItems().every(({item}) => {
    if (item.visualisation === null || item.references.length === 0) {
        return true;
    }
    const {shown, on} = item.copyFull;
    const problem = item.references.some((chip) => chip.problem);
    return shown && !(problem && on) && (on || problem || item.referencesWarning || looksBalanced(item.query ?? '') !== true);
}), workspaceBound);

// Memory doesn't keep growing (Bombadil's own check): page nodes and event listeners, over a minute. They include what
// the browser hasn't cleaned up yet: every load of an item leaves a whole page behind for a while. In a single run of
// 100 s they grew by at most 16,700 and 1,900, so only a leak at nearly every action is seen, not a small one.
export const nodesDontLeak = noResourceLeak({metric: 'dom_nodes', growthLimit: 80_000, windowMillis: 60_000});
export const listenersDontLeak = noResourceLeak({metric: 'js_event_listeners', growthLimit: 10_000, windowMillis: 60_000});

// The iframe of each ready, expanded item gets as high as the page in it: nothing is cut off, no empty space. 2px for
// rounding.
export const itemsFitTheirFrames = catchesUp(() => readyItems().every(({item}) =>
    item.collapsed || Math.abs(item.frameHeight - item.contentHeight) <= 2), workspaceBound);

// The page never scrolls sideways (A11Y-7 in WORKSPACE-UX.md). Bombadil's default actions resize the window to just
// around the widths in the page's media queries.
export const noSidewaysScroll = catchesUp(() => !onWorkspace.current || page.current.tooWide <= 0, workspaceBound);

// A key never loses the focus (A11Y-4): after any key but Tab and Backspace something still has it, if something had it
// before. Not after a link or a Reload page button (another page), in a dialog (closing it gives the focus back to what
// had it when it opened, which can be nothing: the work-in-progress warning opens by itself), or the example buttons,
// which leave nothing selected on purpose (NAV-10 in KEYBOARD-NAVIGATION.md).
export const keysKeepTheFocus = always(() => {
    const before = focused.current;
    const {started} = page.current;
    if (!onWorkspace.current || before === null || before.tag === 'A' || before.inDialog
        || before.part === 'reload'
        || ['reload-workspace', 'show-example', 'show-multiline-example'].includes(before.id)) {
        return true;
    }
    return next(() => ![enter, space, escape, t, ...arrows, ...digits].includes(lastKey.current ?? 0) || page.current.started !== started
        || focused.current !== null);
});

// Each ready item checks against the WORKSPACE's database ('' for none).
export const databaseWarningsFollowDb = catchesUp(() => chosenDatabase.current === null || readyItems().every(
    ({item}) => item.database === null || item.database === chosenDatabase.current), workspaceBound);

// Each ready item's visualisation catches up with its query box: the same text, spaces aside.
export const visualisationFollowsQuery = catchesUp(() => readyItems().every(({item}) =>
    item.visualisation === null || item.query === null
    || item.visualisation === item.query.replace(/\s+/g, '')), workspaceBound);

// No late message overwrites a newer view: once right, the cards' look and the chips stay right for a second, as long
// as what they should show stays the same. A new page in an item (page) counts as a change: after a second load the
// rest can be as before the first, while the new page is ready but its itemState message hasn't arrived yet (the
// WORKSPACE sends it at the load event). itemLooksLikeItsCard and referencesFollowTheirItems still need it to arrive.
const whatTheCardsShow = () => JSON.stringify({
    theme: workspaceTheme.current,
    database: chosenDatabase.current,
    items: itemsOnPage.current.map((item) => [item.id, item.page, item.ready, item.cardColor, item.title, item.query]),
});
export const itemLookStaysRight = staysRight(itemsLookLikeTheirCards, whatTheCardsShow);
export const referencesStayRight = staysRight(referencesMatchTheirItems, whatTheCardsShow);


// --- Export and import (workspace/import-export.js) ---

// The export dialog counts the items it exports: all of them.
export const exportDialogCountsTheItems = always(() =>
    !isOpen('export-dialog') || dialogs.current.exportCount === itemsOnPage.current.length);

// Export can't be clicked exactly when the file name, cleaned up, is empty (exportFileName of workspace-file.js).
export const exportNeedsAName = always(() =>
    !isOpen('export-dialog') || dialogs.current.exportDisabled === dialogs.current.nameIsBlank);

// The extension after the file name is that of the chosen format.
export const fileNameHasItsExtension = always(() => !isOpen('export-dialog') || dialogs.current.exportFormat === null
    || dialogs.current.extension === '.' + exportFormats[dialogs.current.exportFormat as keyof typeof exportFormats]
        .extension);

// At most one of the WORKSPACE's dialogs is open: export, import, the unfinished edit and the work-in-progress
// warning are modal, and none opens another.
export const atMostOneModal = always(() => dialogs.current.open.length <= 1);

// Escape closes the export or import dialog at once.
export const escapeClosesDialogs = always(() =>
    !importOrExportIsOpen() || next(() => lastKey.current !== escape || !importOrExportIsOpen()));

// While the export or import dialog is open, the list stays as it is: no WORKSPACE or item key, and no button behind
// it, changes the items, their titles or the database. Only closing the import dialog with Append, Replace all or
// Import changes them, and then the dialog is closed. Not over two pages: Back or Forward can restore another page as
// it was left, with its own list and an open dialog.
const theList = () => JSON.stringify([chosenDatabase.current, itemsOnPage.current.map((item) => [item.id, item.title])]);
export const listStaysUnderDialog = always(() => {
    if (!importOrExportIsOpen()) {
        return true;
    }
    const was = theList();
    const started = page.current.started;
    return next(() => !importOrExportIsOpen() || page.current.started !== started || theList() === was);
});

// The export dialog never opens while an item has a scope edit open: the unfinished-edit dialog asks first.
export const exportWaitsForOpenEdit = always(() =>
    !isOpen('export-dialog') || itemsOnPage.current.every((item) => !item.openScopeEdit));

// --- Actions ---

// Typing goes to whatever has the focus, also a field inside an item. Bombadil's default typing only types when a
// field of the top page has it, not an iframe. Pieces of a query, a whole one, or one as pasted (generators.ts).
const focusInItem = extract((state) => state.document.activeElement?.tagName === 'IFRAME');

const typeInItem = actions(() => (focusInItem.current
    ? weighted([
        [30, {TypeText: {text: {Regexp: itemQueryFragment}}}],
        [30, {TypeText: {text: {Regexp: wellFormedItemQuery}}}],
        [5, {TypeText: {text: {Regexp: pastedQuery}}}],
        [10, {PressKey: {code: 13}}], // Enter: confirms a scope edit
        [10, {PressKey: {code: 27}}], // Escape
        [10, {PressKey: {code: 8}}], // Backspace
    ]).generate()
    : []));

// Keys on the WORKSPACE's own buttons, as someone without a mouse uses them. Bombadil's default actions only press keys
// in fields. Tab also when nothing has the focus: then it goes to the first stop, Skip to queries.
const pressKeysOnButtons = actions(() => {
    if (!onWorkspace.current || (focused.current !== null && focused.current.tag !== 'BUTTON')) {
        return [];
    }
    return (focused.current === null ? [tab] : [tab, enter, space, escape]).map((code) => ({PressKey: {code}}));
});

// Keyboard navigation (KEYBOARD-NAVIGATION.md): while the focus is in an item's tree, the arrows, Alt with Up and Down to
// the item above and below, Enter to edit and T for the title; there and on a button, a digit for the item with that
// number.
const treeHasFocus = extract((state) => {
    const frame = state.document.activeElement as HTMLIFrameElement | null;
    return frame?.tagName === 'IFRAME'
        && frame.contentDocument?.activeElement?.getAttribute('role') === 'treeitem';
});
const navigateWithKeys = actions(() => {
    if (!onWorkspace.current || dialogs.current.open.length > 0) {
        return [];
    }
    const inTree = treeHasFocus.current;
    const onPage = focused.current === null || focused.current.tag === 'BUTTON';
    return [
        ...(inTree ? [...arrows, enter, t].map((code) => ({PressKey: {code}})) : []),
        ...(inTree ? [38, 40].map((code) => ({PressKey: {code, alt: true}})) : []),
        ...(inTree || onPage ? digits.slice(0, 4).map((code) => ({PressKey: {code}})) : []),
    ];
});

// Undo while it shows: most other actions make it go away.
const clickUndo = actions(() => (undoButton.current && dialogs.current.open.length === 0
    ? [{Click: undoButton.current}] : []));

// The opposite move right after a move, of the same query: the button that is one place further on.
const moveBack = actions(() => {
    const direction = lastMove.current;
    const position = /^Moved to position (\d+)$/.exec(announced.current)?.[1];
    return direction === null || !position || dialogs.current.open.length > 0 ? [] : listButtons.current
        .filter(({fingerprint}) => fingerprint.accessibleName
            === `Move ${direction === 'up' ? 'down' : 'up'} query ${position}`)
        .map((button) => ({Click: button}));
});
const moveQueries = actions(() => (dialogs.current.open.length > 0 ? [] : listButtons.current
    .filter(({fingerprint}) => /^Move /.test(fingerprint.accessibleName ?? ''))
    .map((button) => ({Click: button}))));

// Double clicks on the buttons that change the list, by someone in a hurry or used to double-clicking
const listButtons = extract((state) => {
    const points = new ClickablePoints(new Viewport(state.window));
    const names = ['add', 'duplicate', 'up', 'down', 'remove'].map((name) => `#item-list [data-part="${name}"]`);
    const found = [];
    for (const button of state.document.querySelectorAll<HTMLButtonElement>(['#add-first-item', ...names].join())) {
        const point = button.disabled ? null : points.get(button);
        if (point) {
            found.push({fingerprint: getFingerprint(button), point});
        }
    }
    return found;
});
const doubleClickListButtons = actions(() => (dialogs.current.open.length === 0
    ? listButtons.current.map((button) => ({DoubleClick: button})) : []));

// An older link, opened from a bookmark. Not while a dialog or a scope edit is open, to give those time.
const openLink = registerCustomAction(openOldLinkName, openOldLink);
const openOldLinks = actions(() => (onWorkspace.current && dialogs.current.open.length === 0
    && itemsOnPage.current.every((item) => !item.openScopeEdit) ? oldWorkspaceLinks.map((link) => openLink(link)) : []));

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

// Chooses a database (or none) in the WORKSPACE's database choice, as a user would: Bombadil's default actions don't
// change a <select>. Its position in the list: 0 is No database.
const chooseDatabase = registerCustomAction('chooseDatabase', async (document: Document, window: Window, position: number) => {
    const choice = document.getElementById('database-choice') as HTMLSelectElement | null;
    if (!choice || choice.options.length === 0) {
        return;
    }
    choice.selectedIndex = position % choice.options.length;
    choice.dispatchEvent(new Event('change', {bubbles: true}));
});
// As many positions as the list has, so every database is chosen. An extractor, because the list is the page's.
const databaseCount = extract((state) => (state.document.getElementById('database-choice') as HTMLSelectElement | null)
    ?.options.length ?? 0);
// Not while a dialog is open: a user can't reach the choice behind a modal dialog, and this action would.
const changeDatabase = actions(() => (onWorkspace.current && dialogs.current.open.length === 0
    ? Array.from({length: databaseCount.current}, (_, position) => chooseDatabase(position)) : []));

// Imports a file, as the file picker of Import... would: Bombadil can't use the picker. The file is made in the page
// and put in the hidden input, which then sends its change event. Only when the button could: no dialog open and no
// scope edit, since the button first asks about an open edit (workspace/unfinished-edit.js). Small files on purpose:
// under fuzz every Append makes the list longer.
//  - semicolons with a BOM, no database, a reference (#1)
//  - commas, Ovid, a row without title or query (left out), a reference (1) and doubled quotes
//  - JSON, Embase
//  - two files the WORKSPACE refuses, with a message: no Query column, and a newer version
const importableFiles = [
    {name: 'two-queries.csv', text: '\uFEFFNumber;Title;Query;Database\r\n1;Heart;heart OR cardiac;\r\n2;Both;#1 AND lung;\r\n'},
    {name: 'ovid.csv', text: 'Number,Title,Query,Database\r\n1,Lung,lung OR pulmonary,Ovid\r\n2,,,Ovid\r\n'
        + '3,Both,"1 AND (child OR ""young"")",Ovid\r\n'},
    {name: 'one-query.json', text: JSON.stringify({format: 'medsyntax-workspace', version: 1, database: 'embase',
        items: [{title: 'Kidney', query: 'kidney OR renal'}]}, null, 2)},
    {name: 'no-query-column.csv', text: 'Name;Age\r\nAnn;3\r\n'},
    {name: 'newer-version.json', text: JSON.stringify({format: 'medsyntax-workspace', version: 2, items: []})},
];
const chooseImportFile = registerCustomAction('chooseImportFile', async (document: Document, window: Window,
                                                                         name: string, text: string) => {
    const input = document.getElementById('import-file') as HTMLInputElement | null;
    if (!input) {
        return;
    }
    const files = new window.DataTransfer();
    files.items.add(new window.File([text], name, {type: name.endsWith('.json') ? 'application/json' : 'text/csv'}));
    input.files = files.files;
    input.dispatchEvent(new window.Event('change', {bubbles: true}));
});
const importFile = actions(() => (onWorkspace.current && dialogs.current.open.length === 0
    && itemsOnPage.current.every((item) => !item.openScopeEdit)
    ? importableFiles.map(({name, text}) => chooseImportFile(name, text))
    : []));

// In the export dialog: clear the file name (Bombadil's default typing only adds), or Escape in either dialog.
const clearFileName = registerCustomAction('clearFileName', async (document: Document) => {
    const field = document.getElementById('export-file-name') as HTMLInputElement | null;
    if (field) {
        field.value = '';
        field.dispatchEvent(new Event('input', {bubbles: true}));
    }
});
const inDialog = actions(() => [
    ...(isOpen('export-dialog') ? [clearFileName()] : []),
    ...(importOrExportIsOpen() ? [{PressKey: {code: 27}}] : []),
]);

export const workspaceActions = weighted([
    [30, defaultActions],
    [30, typeInItem],
    [20, clickVisualisation],
    [20, pressKeysOnButtons],
    [20, navigateWithKeys],
    [60, clickUndo],
    [3, doubleClickListButtons],
    [4, moveQueries],
    [200, moveBack],
    [2, openOldLinks],
    [10, changeDatabase],
    [10, importFile],
    [10, inDialog],
]);
