// The WORKSPACE: no button runs while an item has a scope edit open. The click waits, and a dialog asks, for
// each open edit from the top down, what to do with it: accept it (as Enter), discard it, or keep editing. Once
// every edit is accepted or discarded the button runs. Keep editing, or an edit that can't be accepted, stops
// there, with the focus in that edit. This module imports workspace.js, not the other way round: main.js passes
// unfinishedEditIsOpen to startWorkspace.
// The view switch (view-mode.js) counts as a button too. Its radios are clicked by arrow keys as well; a click that
// waits leaves the old view checked, and the replay checks the new one.
// Only one scope edit is open at a time: an item that starts one while another item has one open asks
// askBeforeScopeEdit first (item-keyboard.js), and the same dialog asks about the open one.

import {MedsyntaxDirectCalls} from '../infra/direct-calls.js';
import {itemName, items, setPointerDown} from './workspace.js';

/**
 * @import {Item} from './workspace.js'
 * @import {ItemCalls} from '../infra/direct-calls.js'
 */

const unfinishedEditDialog = /** @type {HTMLDialogElement} */ (document.getElementById('unfinished-edit'));
/** @type {HTMLButtonElement | HTMLInputElement | null} */
let unfinishedEditReplay = null;
// true from the first question until its answers are handled. The dialog is already closed while its close event
// waits, and Firefox then puts the focus back where it was, which may be the input of an empty item.
let settlingScopeEdits = false;
// The item whose scope edit waits for those answers (askBeforeScopeEdit)
/** @type {Item | null} */
let waitingScopeEditItem = null;

/** Whether the dialog is open. */
export function unfinishedEditIsOpen() {
    return unfinishedEditDialog.open;
}

// The direct calls of an item that is ready, or null. Not only after its load event: an item can be used, and have a
// scope edit open, as soon as it offers them (found by Bombadil, clicking while items loaded after a reload).
/** @param {Item} item */
function readyItemCalls(item) {
    return MedsyntaxDirectCalls.ofItem(item.frame.contentWindow);
}

/** @param {Item} item */
function openScopeEdit(item) {
    const calls = readyItemCalls(item);
    return calls !== null && calls.hasOpenScopeEdit();
}

/**
 * Resolves to the choice: 'accept', 'discard', or '' (Keep editing, or Escape).
 * @param {Item} item
 * @returns {Promise<string>}
 */
function askAboutScopeEdit(item) {
    item.element.scrollIntoView({block: 'nearest'});
    /** @type {HTMLElement} */ (document.getElementById('unfinished-edit-text')).textContent =
        'Query ' + itemName(item) + ' has an unfinished edit.';
    unfinishedEditDialog.returnValue = '';
    unfinishedEditDialog.showModal();
    return new Promise((resolve) => unfinishedEditDialog.addEventListener('close', () => {
        resolve(unfinishedEditDialog.returnValue === 'keep' ? '' : unfinishedEditDialog.returnValue);
    }, {once: true}));
}

// Asks about every open edit except that of the item `except`, then runs `done`. Returns false when one stays
// open (Keep editing, or an edit that can't be accepted).
/**
 * @param {Item | null} except
 * @param {() => void} done
 * @returns {Promise<boolean>}
 */
async function settleScopeEdits(except, done) {
    settlingScopeEdits = true;
    try {
        for (const item of items.filter((item) => item !== except && openScopeEdit(item))) {
            const choice = await askAboutScopeEdit(item);
            // settleScopeEdit (item-keyboard.js) puts the focus back in the edit when it stays open. The edit may
            // have gone in the meantime (the item reloaded).
            // openScopeEdit: it is ready.
            if (openScopeEdit(item) && !/** @type {ItemCalls} */ (readyItemCalls(item)).settleScopeEdit(choice)) {
                return false;
            }
        }
    } finally {
        settlingScopeEdits = false;
        waitingScopeEditItem = null;
    }
    done();
    return true;
}

/** @param {HTMLButtonElement | HTMLInputElement} button */
function replayButton(button) {
    if (document.contains(button) && !button.disabled) {
        unfinishedEditReplay = button;
        button.click();
        unfinishedEditReplay = null;
    }
}

/**
 * Called by an item (item-keyboard.js) before it starts a scope edit: whether another item has one open.
 * @param {Window} itemWindow
 * @returns {boolean}
 */
export function otherScopeEditIsOpen(itemWindow) {
    return items.some((item) => item.frame.contentWindow !== itemWindow && openScopeEdit(item));
}

/**
 * An item that loads again in the meantime has no edit that waits.
 * @param {Item} item
 */
function cancelPendingScopeEdit(item) {
    const calls = readyItemCalls(item);
    if (calls) {
        calls.cancelPendingScopeEdit();
    }
}

/**
 * Called by an item whose scope edit waits: resumeScopeEdit starts it once the others are closed.
 * @param {Window} itemWindow
 */
export function askBeforeScopeEdit(itemWindow) {
    const item = items.find((candidate) => candidate.frame.contentWindow === itemWindow);
    // Asked again by the item that already waits (Firefox focuses its empty input again when the dialog
    // closes): it keeps waiting for the answer.
    if (item && item === waitingScopeEditItem) {
        return;
    }
    if (!item || unfinishedEditIsOpen() || settlingScopeEdits) {
        if (item) {
            cancelPendingScopeEdit(item);
        }
        return;
    }
    // Its pointer is still down, and the pointerup may not reach it behind the dialog. After its pointerState
    // message, which is still on its way.
    setTimeout(() => setPointerDown(false), 0);
    waitingScopeEditItem = item;
    settleScopeEdits(item, () => {
        const calls = items.includes(item) ? readyItemCalls(item) : null;
        if (calls) {
            calls.resumeScopeEdit();
        }
    }).then((settled) => {
        if (!settled && items.includes(item)) {
            cancelPendingScopeEdit(item);
        }
    });
}

/** The dialog before a button runs while an item has a scope edit open. */
export function setUpUnfinishedEdit() {
    // Before every other click handler. Not for the header section's toggle: it changes nothing in the list
    // (header-section.js).
    document.addEventListener('click', (event) => {
        // The target can be the document, which has no closest.
        const target = /** @type {Partial<Element> | null} */ (event.target);
        /** @type {HTMLButtonElement | HTMLInputElement | null | undefined} */
        const button = target && target.closest && target.closest('button, input[name="view-mode"]');
        if (!button || button === unfinishedEditReplay || button.id === 'header-section-toggle' || button.closest('dialog')
            || !items.some(openScopeEdit)) {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        settleScopeEdits(null, () => replayButton(button));
    }, true);
}
