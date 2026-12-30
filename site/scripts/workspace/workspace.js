// The WORKSPACE: a list of items, each an EDITOR (../index.html?ws=<id>) in an iframe. This file is the view: the
// items' elements and iframes, their buttons, the keys and the messages. The list as data (order, references that
// follow their item, Undo) is in item-list.js, the link in ../infra/url-state.js.
//
// An item's id stays the same while the page is open; its position is its place in `items`.
//
// Importing it adds the page's listeners, but makes no items: main.js calls startWorkspace. Uses the globals of the
// classic scripts in the head: currentTheme (color-mode.js), viewMode, viewModes and applyView (view-mode.js),
// iframeResize (iframe-resizer).

import {MedsyntaxDatabases} from '../databases.js';
import {MedsyntaxDirectCalls} from '../infra/direct-calls.js';
import {MedsyntaxProtocol} from '../infra/protocol.js';
import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';
import {MedsyntaxUrlState} from '../infra/url-state.js';
import {renumberText, resolveQueries} from '../references.js';
import {MedsyntaxItemList} from './item-list.js';
import {failLoading, finishLoading, startLoading, waitForLoading} from './item-loading.js';
import {MedsyntaxLoadQueue} from './load-queue.js';
import {importedQueries} from './workspace-file.js';

/**
 * @import {Mapping, Removal, Undo} from './item-list.js'
 * @import {Loader} from './load-queue.js'
 * @import {Payloads, ToItemPayloads, ToItemType, ToWorkspaceMessage} from '../infra/protocol.js'
 * @import {ExportItem, FileItem} from './workspace-file.js'
 */

/**
 * An item of the list: its card, its iframe and its state.
 * @typedef {object} Item
 * @property {number} id Stays the same while the page is open.
 * @property {HTMLLIElement} element
 * @property {HTMLIFrameElement} frame
 * @property {string} queryString Its EDITOR's state, as far as the WORKSPACE knows (currentQueryString).
 * @property {boolean} loaded
 * @property {'focusItem' | 'editQuery' | null} focusOnLoad
 * @property {boolean} clearOnLoad
 * @property {number} repairs
 * @property {string | null} [sentReferences]
 * @property {ReturnType<typeof setTimeout>} [copyTimer]
 * @property {ReturnType<typeof setTimeout>[]} [loadingTimers] item-loading.js's.
 */
/**
 * The elements of a card's parts that are no button.
 * @typedef {{title: HTMLTextAreaElement, badge: HTMLElement}} PartElements
 */

/**
 * An element that is always in the WORKSPACE's page.
 * @param {string} id
 * @returns {HTMLElement}
 */
const pageElement = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/**
 * The window of a loaded item (an iframe in the page has one).
 * @param {Item} item
 * @returns {Window}
 */
const loadedWindow = (item) => /** @type {Window} */ (item.frame.contentWindow);

// 9 item colours; they repeat after the last one, so the digit keys 1-9 each pick a different colour.
// 1-4: the textarea borders of https://tedgrm.github.io/picomedsyntax/; then blue, orange, dark green, cyan and
// brown: after blue, light and dark take turns and similar hues are not neighbours (not blue-cyan or orange-brown).
const itemColors = ['#E12A39', '#FFB407', '#89CA26', '#7527A1', '#1F6FD1', '#F2760C', '#14613B', '#17B8C9',
    '#7A4A2B'];

// true while a title, query box or scope edit has the focus
export let editMode = false;

const titlePlaceholder = 'Please input a title for your query here...';

// The titles and queries of the demo in https://tedgrm.github.io/picomedsyntax/, with the query of O nested
// (brackets in brackets in brackets)
const picoExample = [
    ['P (Population/Problem)', 'handover OR "Patient Handoff"[Mesh] OR handoff OR "patient transfer"'],
    ['I (Intervention)', 'SBAR OR ISBAR OR SBAR-R OR ISBARR OR ISOBAR'],
    ['C (Comparison/Control)', ''],
    ['O (Outcome)', 'teamwork OR "inter-professional communication" OR ("communication"[Mesh] OR communication'
        + ' OR ("Interdisciplinary Communication"[Mesh] AND ("Patient Safety"[Mesh] OR "patient safety"'
        + ' OR "safety culture")))'],
];

// A search line by line; the last two lines combine the others, the last one with nested brackets.
const multilineExample = [
    ['Population: MeSH terms', '"Patient Handoff"[Mesh]'],
    ['Population: free text', 'handover OR handoff OR "patient transfer"'],
    ['Population', '#1 OR #2'],
    ['Intervention', 'SBAR OR ISBAR OR SBAR-R OR ISBARR OR ISOBAR'],
    ['Outcome: MeSH terms', '"Communication"[Mesh] OR "Interdisciplinary Communication"[Mesh] OR "Patient Safety"[Mesh]'],
    ['Outcome: free text', 'teamwork OR communication OR "patient safety" OR "safety culture"'],
    ['Outcome', '#5 OR #6'],
    ['Full search', '#3 AND #4 AND #7'],
    ['Full search, nested', '(#1 OR #2) AND (#4 AND (#5 OR (#6 AND #2)))'],
];

/** The items, in their order. */
/** @type {Item[]} */
export const items = [];
let nextItemId = 0;
/** @type {Undo<Item>} */
const undo = MedsyntaxItemList.createUndo(); // the last removal, while Undo is available

// --- The query string of an item

/** @param {Item} item */
function storedTitle(item) {
    return MedsyntaxItemList.storedTitle(item.queryString);
}

/** @param {Item} item */
function itemTitle(item) {
    return MedsyntaxItemList.title(item.queryString);
}

/**
 * The item's query, trimmed.
 * @param {Item} item
 * @returns {string}
 */
export function itemQuery(item) {
    return MedsyntaxItemList.query(item.queryString);
}

/**
 * No title and no query.
 * @param {Item} item
 */
function isClear(item) {
    return MedsyntaxItemList.isClear(item.queryString);
}

/**
 * The newest state, including a change whose message has not arrived yet.
 * @param {Item} item
 * @returns {string}
 */
function currentQueryString(item) {
    const calls = MedsyntaxDirectCalls.ofItem(item.frame.contentWindow);
    const queryString = calls && calls.queryString();
    if (typeof queryString === 'string') {
        setQueryString(item, queryString);
    }
    return item.queryString;
}

/**
 * The title field is in the card header, so what an item says about its title may be outdated.
 * @param {Item} item
 * @param {string} queryString
 */
function setQueryString(item, queryString) {
    item.queryString = queryString;
    const title = part(item, 'title').value;
    if (storedTitle(item) !== title) {
        item.queryString = MedsyntaxUrlState.withParam(queryString, 'querytitle', title);
    }
}

// --- References to other items (#3) in queries: ../references.js

// How the chosen database writes a reference: '#' (#3), '' (Ovid: 3) or 'S' (EBSCO: S3).
/** @returns {string} */
function referencePrefix() {
    return MedsyntaxDatabases.referencePrefix(chosenDatabaseId());
}

/**
 * from, to: the database before and after (ids or null), when the choice changes.
 * @param {string} queryString
 * @param {Mapping} mapping
 * @param {string | null} [from]
 * @param {string | null} [to]
 * @returns {string}
 */
function renumberedQueryString(queryString, mapping, from = chosenDatabaseId(), to = from) {
    return MedsyntaxItemList.renumberedQueryString(queryString, mapping, MedsyntaxDatabases.referencePrefix(from),
        MedsyntaxDatabases.referencePrefix(to));
}

/**
 * @param {Item} item
 * @param {Mapping} mapping
 * @param {boolean} willReload
 * @param {string | null} [from]
 * @param {string | null} [to]
 */
function renumberItem(item, mapping, willReload, from = chosenDatabaseId(), to = from) {
    const calls = MedsyntaxDirectCalls.ofItem(item.frame.contentWindow);
    if (!willReload && calls) {
        // Also for a query without these references: an open scope edit can have them.
        calls.renumberItemReferences(mapping, from, to);
        currentQueryString(item);
        return;
    }
    const queryString = renumberedQueryString(item.queryString, mapping, from, to);
    if (queryString === item.queryString) {
        return;
    }
    item.queryString = queryString;
    // If it is loading the old numbers, it loads again (out of the page and back): what the old one still sends is
    // ignored.
    reloadItem(item);
}

// Every change to the order or number of items goes through this: references follow their item. The numbers change
// first, so that an iframe that loads because of the change has the new ones.
//  - newItems: the items after the change; change() makes it
//  - options: see changeItems in item-list.js (more, moved: the item whose iframe loads again, except)
/**
 * Every change to the order or number of items goes through this: references follow their item.
 * @param {Item[]} newItems
 * @param {() => void} change
 * @param {{more?: Mapping, moved?: Item | null, except?: Item | null}} [options]
 */
export function changeItems(newItems, change, options) {
    items.forEach(currentQueryString);
    MedsyntaxItemList.changeItems(items, newItems, renumberItem, options);
    change();
}

function resolvedItems() {
    return resolveQueries(items.map(itemQuery), referencePrefix());
}

/** Tells each item about its references, and shows what can be copied. */
export function refreshReferences() {
    const resolved = resolvedItems();
    items.forEach((item, position) => {
        const {references, full, problem: ownProblem} = resolved[position];
        const hasReferences = Object.keys(references).length > 0;
        item.element.classList.toggle('has-references', hasReferences);
        part(item, 'copy-full').hidden = !hasReferences;
        part(item, 'copy-full').disabled = full === '';
        /** @type {ToItemPayloads['references']['references']} */
        const payload = {};
        Object.entries(references).forEach(([key, problem]) => {
            // A key is an item's number here ('#' references, resolveQueries).
            const position = Number(key) - 1;
            payload[key] = problem ? {problem} : {
                problem: '',
                color: itemColor(position),
                ink: inkOn(itemColor(position)) === '#ffffff' ? '#ffffff' : '#232323',
                title: key + '. ' + [itemTitle(items[position]), resolved[position].full.slice(0, 500)]
                    .filter((text) => text).join(': '),
            };
        });
        // The other problems already have a warning or a red chip.
        const tooLong = hasReferences && ownProblem.includes('too long') ? 'The query ' + ownProblem + '.' : '';
        const message = {references: payload, warning: tooLong};
        const sent = JSON.stringify(message);
        if (item.loaded && item.sentReferences !== sent) {
            item.sentReferences = sent;
            MedsyntaxTimingMarks.start(loadedWindow(item), 'references');
            sendToItem(item, 'references', message);
        }
    });
}

// --- The link

const writeLinkState = MedsyntaxUrlState.createLinkWriter(window);

function writeLink() {
    writeLinkState({queryStrings: items.map((item) => item.queryString), database: chosenDatabaseId(),
        view: viewMode});
}

// --- Building items

// A button in the card header: a Lucide icon (style.css), with its text in a tooltip (data-tip). The accessible
// name is set elsewhere (aria-label).
/**
 * @param {string} name
 * @param {string} tip
 * @param {string} icon
 * @param {string} [attributes]
 * @param {string} [kind]
 * @returns {string} Its HTML.
 */
function iconButton(name, tip, icon, attributes = '', kind = '') {
    return `<button class="btn icon-button ${kind}" data-part="${name}" data-tip="${tip}" ${attributes}>`
        + `<span class="icon" data-icon="${icon}" aria-hidden="true"></span></button>`;
}

/**
 * @param {HTMLElement} button
 * @param {string} icon
 */
function setIcon(button, icon) {
    /** @type {HTMLElement} */ (button.querySelector('.icon')).dataset.icon = icon;
}

/**
 * A new item, with its card; not yet in the list (placeItem), and its iframe not yet in the card (loadFrame).
 * @param {string} [queryString]
 * @returns {Item}
 */
export function createItem(queryString) {
    const id = nextItemId++;
    const element = document.createElement('li');
    element.className = 'item';
    element.id = 'li_item_' + id;
    element.innerHTML = `
        <div class="card">
            <div class="item-head">
                <span class="badge" data-part="badge"></span>
                <textarea class="item-title" data-part="title" rows="1"></textarea>
                <div class="actions">
                    <span class="button-group">
                        ${iconButton('collapse', 'Collapse', 'chevron-up', `data-label="Collapse" aria-controls="item_editor_${id}"`)}
                        ${iconButton('up', 'Move up', 'arrow-up', 'data-label="Move up"')}
                        ${iconButton('down', 'Move down', 'arrow-down', 'data-label="Move down"')}
                    </span>
                    <span class="button-group query-buttons">
                        ${iconButton('duplicate', 'Duplicate', 'copy-plus', 'data-label="Duplicate"')}
                        ${iconButton('edit', 'Edit query', 'pencil')}
                        ${iconButton('copy', 'Copy query', 'copy')}
                        ${iconButton('copy-full', 'Copy full query', 'files', 'hidden')}
                        ${iconButton('clear', 'Clear query', 'eraser')}
                    </span>
                    <span class="button-group">
                        ${iconButton('add', 'Add query after', 'plus', 'data-label="+ Add query after"', 'primary')}
                        ${iconButton('remove', 'Remove', 'trash-2', 'data-label="Remove"', 'danger')}
                    </span>
                </div>
            </div>
            <div class="item-editor" id="item_editor_${id}">
                <div class="item-loading" hidden>
                    <span class="item-loading-busy" hidden><span class="spinner" aria-hidden="true"></span>Loading…</span>
                    <span class="item-loading-failed" role="alert" hidden>This query didn't load.
                        <button class="btn" data-part="reload">Reload page</button></span>
                    <div class="item-loading-query" aria-hidden="true" hidden></div>
                </div>
            </div>
        </div>`;

    const frame = document.createElement('iframe');
    frame.id = 'page_is_fresh_' + id;
    frame.name = 'iframe' + id;
    // allow-modals: the EDITOR uses alerts, for example for an invalid scope edit.
    frame.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-top-navigation allow-modals');

    /** @type {Item} */
    const item = {id, element, frame, queryString: queryString || '', loaded: false, focusOnLoad: null,
        clearOnLoad: false, repairs: 0};
    frame.addEventListener('load', () => itemLoaded(item));
    setUpTitle(item);
    return item;
}

// An item's iframe has loaded (its load event, or resumeItemLoads).
/** @param {Item} item */
function itemLoaded(item) {
    const frame = item.frame;
    item.loaded = true;
    item.sentReferences = null;
    // An item has finished its start-up before its load event (editor/main.js). If not, it loads again, and
    // what waits for it (focusOnLoad, clearOnLoad) keeps waiting.
    if (repairItem(item)) {
        return;
    }
    loadQueue.leave(item);
    showMissingItem(item);
    // Its page is gone, or it still has no EDITOR that works after the retries.
    if (item.element.classList.contains('is-missing') || !MedsyntaxDirectCalls.ofItem(frame.contentWindow)) {
        failLoading(item);
        return;
    }
    finishLoading(item);
    // A loaded iframe in the page has a window.
    /** @type {Window} */ (frame.contentWindow).addEventListener('wheel', stopCentering, {passive: true});
    sendItemState(item);
    sendToItem(item, 'setTitle', part(item, 'title').value);
    refreshReferences();
    if (item.clearOnLoad) {
        clearItem(item);
    }
    if (dialogIsOpen()) {
        // An iframe behind a modal dialog can still get the focus, and then the dialog's keys (Escape, Enter).
        item.focusOnLoad = null;
    } else if (item.focusOnLoad) {
        focusItem(item, item.focusOnLoad);
    }
}

// Back or Forward can restore the WORKSPACE from the browser's back/forward cache as it was left, with items that were
// loading. An item's page may have loaded while the WORKSPACE was in the cache, without its load event reaching it,
// and the waits of its cover (item-loading.js) counted on in the cache. So an item that has loaded by now gets what its
// load event would have done, and one that hasn't loads again, with its waits from the start.
window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        items.filter((item) => !item.loaded && item.frame.isConnected).forEach(resumeItemLoad);
    }
});

/** @param {Item} item */
function resumeItemLoad(item) {
    // Before its page has started to load, an iframe holds about:blank, which is complete too.
    const itemDocument = item.frame.contentDocument;
    if (itemDocument?.readyState === 'complete' && itemDocument.URL !== 'about:blank') {
        itemLoaded(item);
    } else {
        reloadItem(item);
    }
}

// During quick changes, WebKit can stop loading an item's scripts. Then it loads again at once, at most three times,
// with what was typed in it while it loaded. Returns whether it does.
const maxRepairs = 3;

/**
 * @param {Item} item
 * @returns {boolean} Whether it loads again.
 */
function repairItem(item) {
    const itemWindow = item.frame.contentWindow;
    if (!items.includes(item) || !item.loaded || !itemWindow || MedsyntaxDirectCalls.ofItem(itemWindow)
        || item.repairs >= maxRepairs) {
        return false;
    }
    item.repairs++;
    keepTypedQuery(item, itemWindow);
    reloadItem(item);
    writeLink();
    return true;
}

// A published WORKSPACE loads its items from the EDITOR of its own version (deploy/version-site.js). In a tab that has
// been open for many deploys that page can be gone: then the item shows nothing, and a notice asks to reload the
// WORKSPACE. Its query stays in the list and in the link.
/** @param {Item} item */
function showMissingItem(item) {
    const itemDocument = item.frame.contentDocument;
    item.element.classList.toggle('is-missing', itemDocument !== null && !itemDocument.getElementById('query-input1'));
    pageElement('reload-notice').hidden =
        !items.some((candidate) => candidate.element.classList.contains('is-missing'));
}

// A button, so open scope edits are settled first (unfinished-edit.js).
pageElement('reload-workspace').addEventListener('click', reloadWorkspace);

// With the newest state of every item in the link. Also the button of a card that didn't load (item-loading.js).
function reloadWorkspace() {
    items.forEach(currentQueryString);
    writeLink();
    window.location.reload();
}

/**
 * An item that isn't ready has no state we can read, but its query box is there and takes text.
 * @param {Item} item
 * @param {Window} itemWindow
 */
function keepTypedQuery(item, itemWindow) {
    const box = /** @type {HTMLTextAreaElement | null} */ (itemWindow.document.getElementById('query-input1'));
    if (!box || box.value.trim() === '') {
        return;
    }
    item.queryString = MedsyntaxUrlState.withParam(item.queryString, 'query', box.value);
}

/** @param {Item} item */
function setUpTitle(item) {
    const title = part(item, 'title');
    title.value = storedTitle(item).replace(/[\r\n]/g, ''); // as a one-line field does
    title.addEventListener('input', () => {
        keepOneLine(title);
        currentQueryString(item);
        setQueryString(item, item.queryString);
        sendToItem(item, 'setTitle', title.value);
        refreshItem(item);
        refreshReferences();
        writeLink();
    });
    title.addEventListener('focus', () => {
        editMode = true;
    });
    title.addEventListener('blur', () => {
        editMode = false;
        title.scrollLeft = 0; // in cards, the start of a title that is cut off
    });
    // Tab to it selects its text, as in a one-line field.
    title.addEventListener('keyup', (event) => {
        if (event.key === 'Tab') {
            title.select();
        }
    });
    title.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) {
            event.preventDefault();
        }
        if (event.key === 'Escape' && !event.isComposing) {
            event.preventDefault(); // Safari: stay in full screen
            selectItem(item);
        }
    });
}

// At most this many items load at the same time (load-queue.js). An item that waits for its turn has no iframe in its
// card, and its cover shows its query.
const loadsAtOnce = 10;
/** @type {Loader<Item>} */
const loader = {atOnce: loadsAtOnce, load: loadFrame, wait: waitForLoading};
const loadQueue = MedsyntaxLoadQueue.createLoadQueue(loader);

/**
 * Loads an item of the list, or loads it again, once it is its turn.
 * @param {Item} item
 */
function reloadItem(item) {
    item.loaded = false;
    item.frame.remove();
    loadQueue.add(item);
}

// The item's state is after the # of its address (hosts/workspace-host.js): the server gets only ?ws=<id>, so no
// length of query or title gives a 414 or 431. A new address that differs from the old one only after the # loads
// nothing in an iframe, so reloadItem takes it out of the page and this puts it back, which always loads it
// (iframe-resizer stays).
/** @param {Item} item */
function loadFrame(item) {
    const frame = item.frame;
    frame.setAttribute('src', '../index.html?ws=' + item.id + '#' + item.queryString);
    startLoading(item, () => loadQueue.leave(item));
    /** @type {HTMLElement} */ (item.element.querySelector('.item-editor')).append(frame);
    if (!frame.iFrameResizer) {
        iframeResize({license: 'GPLv3', log: false, onResized: () => fitItem(item)}, frame);
    }
}

/**
 * A part of the item's card (data-part): every card has each. The title is a field, the badge a span, the others
 * are buttons.
 * @template {string} Name
 * @param {Item} item
 * @param {Name} name
 * @returns {Name extends keyof PartElements ? PartElements[Name] : HTMLButtonElement}
 */
function part(item, name) {
    return /** @type {any} */ (item.element.querySelector('[data-part="' + name + '"]'));
}

/**
 * The item of an element in the list.
 * @param {Node} element
 * @returns {Item | undefined}
 */
function itemOf(element) {
    return items.find((item) => item.element.contains(element));
}

/**
 * Put an item in the list at this position. This (re)loads its iframe, and no other, once it is its turn.
 * @param {Item} item
 * @param {number} position
 */
export function placeItem(item, position) {
    const next = items[position];
    items.splice(position, 0, item);
    pageElement('item-list').insertBefore(item.element, next ? next.element : null);
    reloadItem(item);
}

/**
 * Takes the item out of the list.
 * @param {Item} item
 * @returns {number} Its position.
 */
function takeItem(item) {
    const position = items.indexOf(item);
    items.splice(position, 1);
    item.element.remove();
    loadQueue.leave(item);
    return position;
}

// --- Showing the state of the list

/** @param {string} hex */
function luminance(hex) {
    const [red, green, blue] = [1, 3, 5].map((start) => {
        const value = parseInt(hex.slice(start, start + 2), 16) / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/**
 * White if it has at least 4.5:1 contrast on the colour, otherwise dark.
 * @param {string} hex
 */
function inkOn(hex) {
    return 1.05 / (luminance(hex) + 0.05) >= 4.5 ? '#ffffff' : 'var(--badge-dark-ink)';
}

/** @param {number} position */
function itemColor(position) {
    return itemColors[position % itemColors.length];
}

/** Shows every item's number, colour and buttons, and writes the link. */
export function refreshList() {
    items.forEach((item, position) => {
        const number = position + 1;
        const color = itemColor(position);
        item.element.style.setProperty('--item-color', color);
        item.element.style.setProperty('--item-ink', inkOn(color));
        // Not the title: iframe-resizer sets that to the title of the page inside.
        item.frame.setAttribute('aria-label', 'Editor of query ' + number);
        part(item, 'badge').textContent = String(number);
        part(item, 'title').setAttribute('aria-label', 'Title of query ' + number);
        /** @type {NodeListOf<HTMLElement>} */ (item.element.querySelectorAll('[data-label]')).forEach((button) => {
            // The accessible name starts with the visible text (WCAG 2.5.3).
            button.setAttribute('aria-label', button.dataset.label
                + (button.dataset.part === 'add' ? ' ' : ' query ') + number);
        });
        part(item, 'up').disabled = position === 0;
        part(item, 'down').disabled = position === items.length - 1;
        refreshCollapse(item);
        refreshItem(item);
        sendItemState(item);
    });
    refreshReferences();
    writeLink();
}

/**
 * The item's title, or its number if it has none
 * @param {Item} item
 * @returns {string}
 */
export function itemName(item) {
    return itemTitle(item) || String(items.indexOf(item) + 1);
}

/** @param {Item} item */
function refreshItem(item) {
    /** @type {Record<string, string>} */
    const labels = {edit: 'Edit', copy: 'Copy', 'copy-full': 'Copy full', clear: 'Clear'};
    ['edit', 'copy', 'copy-full', 'clear'].forEach((name) => {
        const label = labels[name];
        part(item, name).setAttribute('aria-label', label + ' query ' + itemName(item));
    });
    part(item, 'copy').disabled = itemQuery(item) === '';
    // Collapsed and without a title, the start of the query shows which item it is.
    part(item, 'title').placeholder = item.element.classList.contains('is-collapsed')
        ? itemQuery(item) || 'Empty query' : titlePlaceholder;
    fitTitle(item);
    part(item, 'remove').disabled = items.length === 1 && isClear(item);
    ['show-example', 'show-multiline-example'].forEach((id) => {
        pageElement(id).hidden = !items.every(isClear);
    });
}

// The title is a textarea, because in rows a long one wraps (an input can't). It holds one line of text all the same.

/**
 * Line breaks in pasted text become spaces. The cursor stays where it is.
 * @param {HTMLTextAreaElement} title
 */
function keepOneLine(title) {
    const oneLine = (/** @type {string} */ text) => text.replace(/[\r\n]+/g, ' ');
    if (oneLine(title.value) !== title.value) {
        const cursor = oneLine(title.value.slice(0, title.selectionStart)).length;
        title.value = oneLine(title.value);
        title.setSelectionRange(cursor, cursor);
    }
}

const titlesFitByCss = CSS.supports('field-sizing', 'content');

/**
 * In rows, a title field as high as its text. Only for a browser without CSS field-sizing (style.css).
 * @param {Item} item
 */
function fitTitle(item) {
    if (titlesFitByCss) {
        return;
    }
    const title = part(item, 'title');
    title.style.height = '';
    if (viewMode === 'minimal') {
        title.style.height = title.scrollHeight + 2 + 'px'; // with its border
    }
}

/** @param {Item} item */
function refreshCollapse(item) {
    const collapsed = item.element.classList.contains('is-collapsed');
    const button = part(item, 'collapse');
    button.dataset.label = button.dataset.tip = collapsed ? 'Expand' : 'Collapse';
    setIcon(button, collapsed ? 'chevron-down' : 'chevron-up');
    button.setAttribute('aria-label', button.dataset.label + ' query ' + (items.indexOf(item) + 1));
    button.setAttribute('aria-expanded', String(!collapsed));
}

/**
 * @param {Item} item
 * @param {boolean} collapsed
 */
function setCollapsed(item, collapsed) {
    item.element.classList.toggle('is-collapsed', collapsed);
    refreshCollapse(item);
    refreshItem(item);
    if (!collapsed) {
        // It had no size while hidden.
        // An item that waits for its turn to load has no iframe-resizer yet (loadFrame).
        /** @type {{resize(): void} | undefined} */ (item.frame.iFrameResizer)?.resize();
    }
}

// iframe-resizer can miss a change, such as while this page is hidden, and then keeps a wrong height. So the
// item reports changes too, and its real height decides.
/**
 * Fits the iframe to its EDITOR's height.
 * @param {Item} item
 */
export function fitItem(item) {
    const body = item.frame.contentDocument && item.frame.contentDocument.body;
    const height = body ? body.getBoundingClientRect().height : 0;
    if (height > 0) { // 0 while collapsed
        item.frame.style.height = height + 'px';
    }
    if (centeredItem) {
        scrollToCenter(centeredItem);
    }
}

// --- Centering the selected item. Its height, or that of one above it, can still change just after it was
// selected (expanding, loading, a query box that hides): it is centered again, unless the user scrolls.

const centeringTime = 500;
/** @type {Item | null} */
let centeredItem = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let centeringTimer;

function stopCentering() {
    clearTimeout(centeringTimer);
    centeredItem = null;
}

/** @param {Item} item */
function scrollToCenter(item) {
    const card = /** @type {HTMLElement} */ (item.element.querySelector('.card'));
    // Too tall: its title and the start of its query.
    card.scrollIntoView({block: card.offsetHeight > window.innerHeight ? 'start' : 'center'});
}

/** @param {Item} item */
function centerItem(item) {
    stopCentering();
    scrollToCenter(item);
    centeredItem = item;
    centeringTimer = setTimeout(stopCentering, centeringTime);
}

document.addEventListener('wheel', stopCentering, {passive: true});

/** @param {string} text */
function announce(text) {
    pageElement('workspace-status').textContent = text;
}

// --- Messages to the items (the messages and their payloads: ../infra/protocol.js)

/**
 * Only to an item that has loaded.
 * @template {ToItemType} T
 * @param {Item} item
 * @param {T} type
 * @param {ToItemPayloads[T]} payload
 */
function sendToItem(item, type, payload) {
    if (item.loaded) {
        // A loaded item has a window. Payloads[T] is ToItemPayloads[T] for these types (protocol.js).
        MedsyntaxProtocol.post(/** @type {Window} */ (item.frame.contentWindow), window.location.origin, type,
            /** @type {Payloads[T]} */ (payload));
    }
}

/** @param {Item} item */
function sendItemState(item) {
    const position = items.indexOf(item);
    if (item.loaded) {
        // Timed in the item's own timeline (../infra/timing-marks.js); the item ends it when it has applied it.
        MedsyntaxTimingMarks.start(loadedWindow(item), 'itemState');
    }
    sendToItem(item, 'itemState', {
        color: itemColor(position), number: position + 1, theme: currentTheme(), database: chosenDatabaseId(),
    });
}

document.addEventListener('medsyntax:theme', () => items.forEach(sendItemState));

// message: 'focusItem' for the item itself, in its tree, or 'editQuery' for its query box. Waits until the
// item has loaded.
/**
 * @param {Item} item
 * @param {'focusItem' | 'editQuery'} [message]
 */
function focusItem(item, message = 'focusItem') {
    if (!item.loaded) {
        item.focusOnLoad = message;
        loadQueue.now(item);
        return;
    }
    item.focusOnLoad = null;
    item.frame.focus({preventScroll: true});
    loadedWindow(item).focus();
    sendToItem(item, message, null);
}

// A pending focus of another item must not take the focus away again.
function clearPendingFocus() {
    items.forEach((item) => {
        item.focusOnLoad = null;
    });
}

/**
 * Make the item itself current in navigation mode.
 * @param {Item} item
 */
function selectItem(item) {
    clearPendingFocus();
    setCollapsed(item, false);
    focusItem(item);
}

/**
 * @param {Item} item
 * @param {string} name
 */
function focusPart(item, name) {
    stopCentering();
    clearPendingFocus();
    loadQueue.now(item);
    part(item, name).focus({preventScroll: true});
    item.element.scrollIntoView({block: 'nearest'});
}

// --- Tooltips of the card's icon buttons (style.css). Escape hides them until the pointer moves or the focus
// goes elsewhere (WCAG 1.4.13). Escape keeps its other jobs.

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        document.body.classList.add('tips-hidden');
    }
});
['pointermove', 'focusin'].forEach((type) => {
    document.addEventListener(type, () => document.body.classList.remove('tips-hidden'));
});

// --- Number keys: a digit selects the item with that number. A digit soon after it extends the number, if
// there is such an item. The focus goes to another iframe in between, so the number is kept here.

const numberPause = 1000;
/** The number typed so far. */
export let typedNumber = '';
/** @type {ReturnType<typeof setTimeout> | undefined} */
let typedNumberTimer;

function clearTypedNumber() {
    clearTimeout(typedNumberTimer);
    typedNumber = '';
}

/** @param {string} digit */
function selectByDigit(digit) {
    const number = [typedNumber + digit, digit].find((candidate) => items[Number(candidate) - 1]);
    clearTypedNumber();
    if (!number) {
        announce('No query ' + digit);
        return;
    }
    typedNumber = number;
    typedNumberTimer = setTimeout(clearTypedNumber, numberPause);
    selectItem(items[Number(number) - 1]);
}

// The switch. Off: only in navigation mode (WCAG 2.1.4).
const numberKeysStorageKey = 'medsyntaxqa-number-keys';
const numberKeysSwitch = /** @type {HTMLInputElement} */ (pageElement('number-keys'));

// Whether a modal dialog is open (the work-in-progress warning, the unfinished-edit dialog): their modules import
// this one, so main.js passes it in (startWorkspace).
/** @type {() => boolean} */
let dialogIsOpen = () => false;

function numberKeysEverywhere() {
    return numberKeysSwitch.checked;
}

try {
    numberKeysSwitch.checked = localStorage.getItem(numberKeysStorageKey) !== 'off';
} catch (error) {
    numberKeysSwitch.checked = true; // storage is blocked
}
numberKeysSwitch.addEventListener('change', () => {
    try {
        localStorage.setItem(numberKeysStorageKey, numberKeysSwitch.checked ? 'on' : 'off');
    } catch (error) {
        // storage is blocked: the choice lasts until the page closes
    }
});

document.addEventListener('keydown', (event) => {
    if (!/^[0-9]$/.test(event.key) || event.ctrlKey || event.altKey || event.metaKey || event.repeat
        || event.isComposing
        || /** @type {Element} */ (event.target).matches('textarea, input:not([type=radio], [type=checkbox])')
        || !numberKeysEverywhere() || dialogIsOpen()) { // not behind a dialog
        return;
    }
    event.preventDefault();
    selectByDigit(event.key);
});

// --- Actions

function clearUndo() {
    undo.clear();
    pageElement('undo-toast').hidden = true;
}

/**
 * @param {number} position
 * @param {string} queryString
 * @param {string} message What is announced, before the number.
 */
function addItem(position, queryString, message) {
    clearUndo();
    const item = createItem(queryString);
    changeItems(MedsyntaxItemList.withItemAt(items, position, item), () => placeItem(item, position));
    refreshList();
    focusPart(item, 'title');
    announce(message + ' ' + (position + 1));
}

/**
 * In place of the clear items.
 * @param {string[][]} example [title, query] per item.
 */
function showExample(example) {
    items.forEach(currentQueryString);
    if (!items.every(isClear)) {
        return;
    }
    clearUndo();
    [...items].forEach(takeItem);
    example.forEach(([title, query], position) => {
        placeItem(createItem(new URLSearchParams({
            querytitle: MedsyntaxUrlState.compress(title),
            // its references (#1) in the form of the chosen database
            query: MedsyntaxUrlState.compress(renumberText(query, {}, [], '#', referencePrefix()).text),
        }).toString()), position);
    });
    refreshList();
    // Nothing is selected and no text field is active, as after opening the page.
    /** @type {HTMLElement} */ (document.activeElement).blur();
    announce('Example added: ' + example.length + ' queries');
}

/** @param {Item} item */
function duplicateItem(item) {
    addItem(items.indexOf(item) + 1, currentQueryString(item), 'Duplicated as query');
}

/**
 * An item with a title or a query is only removed after a confirmation.
 * @param {Item} item
 */
function confirmRemoval(item) {
    const query = MedsyntaxItemList.query(currentQueryString(item));
    const title = itemTitle(item);
    if (title === '' && query === '') {
        return true;
    }
    return window.confirm('Remove query ' + (items.indexOf(item) + 1) + (title ? ' "' + title + '"' : '') + '?');
}

/** @param {Item} item */
function removeItem(item) {
    const position = items.indexOf(item);
    // Older missing references can't come back any more: Undo is for this removal only.
    const olderMissing = MedsyntaxItemList.removalMapping;
    // The list is never empty: one clear item takes the place of the only item.
    const replacement = items.length === 1 ? createItem() : null;
    undo.remember({queryString: renumberedQueryString(currentQueryString(item), olderMissing), position,
        replacement});
    changeItems(replacement ? [replacement] : MedsyntaxItemList.without(items, item), () => {
        takeItem(item);
        if (replacement) {
            placeItem(replacement, 0);
        }
    }, {more: olderMissing});
    refreshList();
    pageElement('undo-toast-text').textContent = 'Query ' + (position + 1) + ' removed';
    pageElement('undo-toast').hidden = false;
    announce('Query ' + (position + 1) + ' removed. Undo is available.');
    if (replacement) {
        focusPart(replacement, 'title');
    } else {
        // Not the neighbour's Remove button: a second Enter would remove that item too.
        focusPart(items[Math.min(position, items.length - 1)], 'collapse');
    }
}

function undoRemove() {
    // Its button shows only while there is one.
    const {queryString, position, replacement} =
        /** @type {Removal<Item>} */ (undo.pending());
    clearUndo();
    const item = createItem(queryString);
    if (replacement) {
        currentQueryString(replacement);
    }
    const replaced = replacement && isClear(replacement);
    const others = replaced ? MedsyntaxItemList.without(items, replacement) : items;
    changeItems(MedsyntaxItemList.withItemAt(others, position, item), () => {
        if (replaced) {
            takeItem(/** @type {Item} */ (replacement));
        }
        placeItem(item, position);
    }, {more: MedsyntaxItemList.restoreMapping(position), except: item});
    refreshList();
    focusPart(item, 'collapse');
    announce('Query ' + (position + 1) + ' restored');
}

/**
 * Clears the query, not the title. Waits until the item has loaded.
 * @param {Item} item
 */
function clearItem(item) {
    item.clearOnLoad = !item.loaded;
    sendToItem(item, 'clearQuery', null);
}

/** @param {Item} item */
function editQuery(item) {
    setCollapsed(item, false);
    focusItem(item, 'editQuery');
}

/** @type {Record<string, {tip: string, icon: string}>} */
const copyButtons = {copy: {tip: 'Copy query', icon: 'copy'}, 'copy-full': {tip: 'Copy full query', icon: 'files'}};

/**
 * @param {Item} item
 * @param {string} name
 */
function resetCopyButton(item, name) {
    const button = part(item, name);
    button.dataset.tip = copyButtons[name].tip;
    setIcon(button, copyButtons[name].icon);
    button.classList.remove('tip-shown');
}

/**
 * For a moment, the button's icon and tooltip show the result.
 * @param {Item} item
 * @param {string} name
 * @param {string} text
 */
function showCopyResult(item, name, text) {
    const button = part(item, name);
    clearTimeout(item.copyTimer);
    Object.keys(copyButtons).forEach((other) => resetCopyButton(item, other));
    button.dataset.tip = text;
    setIcon(button, text === 'Copied' ? 'check' : 'x');
    button.classList.add('tip-shown');
    announce('Query ' + itemName(item) + ': ' + text.toLowerCase());
    item.copyTimer = setTimeout(() => resetCopyButton(item, name), 2000);
}

/** @param {Item} item */
async function copyQuery(item) {
    const queryBox = item.loaded && /** @type {HTMLTextAreaElement | null} */ (
        /** @type {Document} */ (item.frame.contentDocument).getElementById('query-input1'));
    try {
        await navigator.clipboard.writeText(queryBox ? queryBox.value
            : MedsyntaxUrlState.param(item.queryString, 'query'));
        showCopyResult(item, 'copy', 'Copied');
    } catch (error) {
        showCopyResult(item, 'copy', 'Not copied');
    }
}

/** @param {Item} item */
async function copyFullQuery(item) {
    items.forEach(currentQueryString);
    const {full} = resolvedItems()[items.indexOf(item)];
    try {
        if (!full) {
            throw new Error('a reference has a problem');
        }
        await navigator.clipboard.writeText(full);
        showCopyResult(item, 'copy-full', 'Copied');
    } catch (error) {
        showCopyResult(item, 'copy-full', 'Not copied');
    }
}

/**
 * @param {Item} item
 * @param {'up' | 'down'} direction
 */
function moveItem(item, direction) {
    clearUndo();
    const {list: newItems, position} = MedsyntaxItemList.moved(items, item, direction);
    changeItems(newItems, () => {
        takeItem(item);
        // The iframe loads again in its new place.
        placeItem(item, position);
    }, {moved: item});
    refreshList();
    const opposite = direction === 'up' ? 'down' : 'up';
    focusPart(item, part(item, direction).disabled ? opposite : direction);
    announce('Moved to position ' + (position + 1));
}

// A card the user goes to, or uses, loads at once. Both events: a click focuses no button in Safari, and Tab clicks
// nothing.
['focusin', 'click'].forEach((type) => {
    pageElement('item-list').addEventListener(type, (event) => {
        const item = itemOf(/** @type {Element} */ (event.target));
        if (item) {
            loadQueue.now(item);
        }
    });
});

pageElement('item-list').addEventListener('click', (event) => {
    const button = /** @type {Element} */ (event.target).closest('button');
    if (!button) {
        return;
    }
    // A button in the list is in a card.
    const item = /** @type {Item} */ (itemOf(button));
    switch (button.dataset.part) {
        case 'reload':
            reloadWorkspace();
            break;
        case 'edit':
            editQuery(item);
            break;
        case 'copy':
            focusPart(item, 'copy');
            copyQuery(item);
            break;
        case 'copy-full':
            focusPart(item, 'copy-full');
            copyFullQuery(item);
            break;
        case 'add':
            addItem(items.indexOf(item) + 1, '', 'Added query');
            break;
        case 'duplicate':
            duplicateItem(item);
            break;
        case 'remove':
            if (confirmRemoval(item)) {
                removeItem(item);
            }
            break;
        case 'clear':
            clearItem(item);
            focusPart(item, 'clear');
            announce('Query ' + itemName(item) + ' cleared');
            break;
        case 'up':
        case 'down':
            moveItem(item, /** @type {'up' | 'down'} */ (button.dataset.part));
            break;
        case 'collapse':
            setCollapsed(item, !item.element.classList.contains('is-collapsed'));
            break;
    }
});
// There is always an item.
pageElement('skip-to-queries').addEventListener('click', () => selectItem(items[0]));
pageElement('add-first-item').addEventListener('click', () => addItem(0, '', 'Added query'));
pageElement('show-example').addEventListener('click', () => showExample(picoExample));
pageElement('show-multiline-example').addEventListener('click', () => showExample(multilineExample));
pageElement('undo-button').addEventListener('click', undoRemove);

// --- Hiding a query box after it lost the focus. Hiding it moves what is below, so this waits until the
// pointer is up anywhere in the WORKSPACE; a click that took the focus away then still reaches its target.

/** @type {Set<Item>} */
const boxesToHide = new Set();
let pointerIsDown = false;

function hideQueryBoxes() {
    // Not while another window has the focus: the user comes back to the same box.
    if (pointerIsDown || !document.hasFocus()) {
        return;
    }
    boxesToHide.forEach((item) => sendToItem(item, 'hideQueryBox', null));
    boxesToHide.clear();
}

/**
 * The pointer is down (true) or up anywhere in the WORKSPACE.
 * @param {boolean} isDown
 */
export function setPointerDown(isDown) {
    pointerIsDown = isDown;
    if (isDown) {
        stopCentering();
    }
    if (!isDown) {
        setTimeout(hideQueryBoxes, 50);
    }
}

document.addEventListener('pointerdown', () => setPointerDown(true), true);
document.addEventListener('pointerup', () => setPointerDown(false), true);
document.addEventListener('pointercancel', () => setPointerDown(false), true);
window.addEventListener('focus', () => setTimeout(hideQueryBoxes, 50));

// --- The database choice (../databases.js): one for the whole workspace, as db=<id> in the link. The items check
// their queries against it (itemState). No db in the link, an empty or an unknown one: no database, and writeLink
// leaves db out, so links from before the choice open as they always did.

const databaseChoice = /** @type {HTMLSelectElement} */ (pageElement('database-choice'));
const databaseChoiceSub = pageElement('database-choice-sub');
const noDatabaseSub = databaseChoiceSub.textContent;

/**
 * The id of the chosen database, or null for none.
 * @returns {string | null}
 */
function chosenDatabaseId() {
    const database = MedsyntaxDatabases.byId(databaseChoice.value);
    return database ? database.id : null;
}

function showDatabaseSub() {
    const database = MedsyntaxDatabases.byId(databaseChoice.value);
    databaseChoiceSub.textContent = database ? database.sub : noDatabaseSub;
    databaseChoiceSub.hidden = databaseChoiceSub.textContent === '';
    databaseChoice.title = databaseChoiceSub.textContent;
}

MedsyntaxDatabases.databases.forEach((database) => databaseChoice.add(new Option(database.label, database.id)));
databaseChoice.value = MedsyntaxDatabases.byId(MedsyntaxUrlState.readLink(window.location.search,
    window.location.hash).database)?.id || '';
showDatabaseSub();
// The database whose form the references in the queries have (#1, Ovid 1, EBSCO S1).
let databaseOfReferences = chosenDatabaseId();
/** Follows a new database choice: the references in every query in its form, and the items' warnings. */
function applyDatabaseChoice() {
    // Until each item's database warnings follow (editor/item-database.js; ../infra/timing-marks.js)
    items.filter((item) => item.loaded)
        .forEach((item) => MedsyntaxTimingMarks.start(loadedWindow(item), 'databaseWarnings'));
    showDatabaseSub();
    const from = databaseOfReferences;
    const to = chosenDatabaseId();
    databaseOfReferences = to;
    if (MedsyntaxDatabases.referencePrefix(from) !== MedsyntaxDatabases.referencePrefix(to)) {
        // The references in every query in the new form. Undo would bring back a query in the old one.
        clearUndo();
        items.forEach(currentQueryString);
        items.forEach((item) => renumberItem(item, {}, false, from, to));
        refreshReferences();
    }
    items.forEach(sendItemState);
    writeLink();
}
databaseChoice.addEventListener('change', applyDatabaseChoice);

/**
 * Chooses a database, as the user does with the database choice.
 * @param {string | null} databaseId
 */
function chooseDatabase(databaseId) {
    databaseChoice.value = MedsyntaxDatabases.byId(databaseId)?.id ?? '';
    applyDatabaseChoice();
}

// --- Export and import: the dialogs in import-export.js, the files in workspace-file.js

/**
 * Every item's title and query as stored, newest, in order, and the chosen database.
 * @returns {{items: ExportItem[], database: string | null}}
 */
export function exportedState() {
    items.forEach(currentQueryString);
    return {
        items: items.map((item) => ({title: storedTitle(item),
            query: MedsyntaxUrlState.param(item.queryString, 'query')})),
        database: chosenDatabaseId(),
    };
}

/** The id of the chosen database, or null for none. */
export function chosenDatabase() {
    return chosenDatabaseId();
}

/** Whether every item is clear: an import then takes their place. */
export function allItemsClear() {
    items.forEach(currentQueryString);
    return items.every(isClear);
}

/**
 * Brings in the items of a file, after the others (append) or in place of all of them (replace), with the database
 * chosen for them: the others' references follow a change of database first, then the file's references are
 * renumbered to their new places and written in its form. No Undo: the dialog says so.
 * @param {FileItem[]} fileItems
 * @param {string | null} fileDatabase The database whose form the file's references have.
 * @param {{replace: boolean, database: string | null}} options database: the one to keep.
 */
export function importItems(fileItems, fileDatabase, {replace, database}) {
    clearUndo();
    if (database !== chosenDatabaseId()) {
        chooseDatabase(database);
    }
    const start = replace ? 0 : items.length;
    const created = importedQueries(fileItems, start + 1, MedsyntaxDatabases.referencePrefix(fileDatabase),
        referencePrefix()).map(({title, query}) => createItem(new URLSearchParams({
        querytitle: MedsyntaxUrlState.compress(title),
        query: MedsyntaxUrlState.compress(query),
    }).toString()));
    if (replace) {
        [...items].forEach(takeItem);
        created.forEach((item, position) => placeItem(item, position));
    } else {
        // Nothing moves, so nothing is renumbered; through changeItems all the same.
        changeItems([...items, ...created], () => created.forEach((item, index) => placeItem(item, start + index)));
    }
    refreshList();
    /** @type {HTMLElement} */ (document.activeElement).blur();
    announce(created.length + (created.length === 1 ? ' query' : ' queries') + ' imported');
}

// --- The view (view-mode.js): cards ('full'), or rows ('minimal', its name in the link). They differ in arrangement
// only (style.css). No item reloads. A scope edit that is open is settled first (unfinished-edit.js), as for any
// button.

/**
 * @param {string} mode
 * @param {HTMLInputElement} radio
 */
function setView(mode, radio) {
    if (!viewModes.includes(mode) || mode === viewMode) {
        return;
    }
    viewMode = mode;
    applyView();
    items.forEach(fitTitle);
    writeLink();
    radio.focus();
    announce(mode === 'minimal' ? 'Rows view' : 'Cards view');
}

/** @type {NodeListOf<HTMLInputElement>} */
const viewModeRadios = document.querySelectorAll('input[name="view-mode"]');
viewModeRadios.forEach((radio) => {
    radio.addEventListener('change', () => setView(radio.value, radio));
});
window.addEventListener('resize', () => items.forEach(fitTitle));

// --- Messages from the items (../infra/protocol.js)

window.addEventListener('message', (event) => {
    // Only our own items, from our own origin.
    if (event.origin !== window.location.origin) {
        console.error('Message received from unauthorized origin!');
        return;
    }
    const item = items.find((candidate) => candidate.frame.contentWindow === event.source);
    if (!item || !MedsyntaxProtocol.isMessage(event, window, event.source, MedsyntaxProtocol.toWorkspace)) {
        return;
    }
    /** @type {ToWorkspaceMessage} */
    const message = event.data;

    switch (message.type) {
        case 'setEditMode':
            editMode = message.payload;
            break;
        case 'updateUrl': {
            // The numbers in its query string can be old by now, so it is only a sign: what the item holds is
            // always the newest.
            const {id} = MedsyntaxProtocol.parseUpdateUrlPayload(message.payload);
            if (id === String(item.id)) {
                currentQueryString(item);
                refreshItem(item);
                refreshReferences();
                writeLink();
            }
            break;
        }
        case 'moveFocus': {
            // Alt+Up (-1) or Alt+Down (1) in an item
            clearTypedNumber();
            const neighbour = items[items.indexOf(item) + message.payload];
            if (neighbour) {
                selectItem(neighbour);
            }
            break;
        }
        case 'selectNumber': {
            // A digit in an item, in its tree or not
            const {digit, inTree} = message.payload;
            if (/^[0-9]$/.test(digit) && (inTree || numberKeysEverywhere())) {
                selectByDigit(digit);
            }
            break;
        }
        case 'centerItem':
            centerItem(item);
            break;
        case 'itemResized':
            fitItem(item);
            break;
        case 'focusTitle':
            // T in an item
            focusPart(item, 'title');
            break;
        case 'pointerState':
            setPointerDown(message.payload);
            break;
        case 'queryBoxLeft':
            boxesToHide.add(item);
            setTimeout(hideQueryBoxes, 0);
            break;
    }
});

// --- Start: the items in the link without the clear ones, but never an empty list

// dialogIsOpen: whether a modal dialog is open, so the number keys do nothing.
/**
 * Makes the items of the link.
 * @param {{dialogIsOpen: () => boolean}} options
 */
export function startWorkspace({dialogIsOpen: isOpen}) {
    dialogIsOpen = isOpen;
    // The state is after the # (infra/url-state.js): opening a link that differs only there does not load the page
    // again. Our own changes (replaceState) fire no hashchange, so this is another link.
    window.addEventListener('hashchange', () => window.location.reload());
    MedsyntaxItemList.keptOnLoad(
        MedsyntaxUrlState.readLink(window.location.search, window.location.hash).queryStrings, referencePrefix())
        .forEach((queryString, position) => placeItem(createItem(queryString), position));
    if (items.length === 0) {
        placeItem(createItem(), 0);
    }
    refreshList();
}
