// An EDITOR embedded in the WORKSPACE (?ws=<id>), called an item: what it shows, and its messages.
// Does nothing in an EDITOR that is opened directly.
//
// Importing it starts nothing: main.js calls setUpItem, and passes in what the keyboard module (item-keyboard.js,
// which imports this one) does for it. No import cycles (unit/import-cycles.test.js).

import {MedsyntaxProtocol} from '../infra/protocol.js';
import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';
import {MedsyntaxScopeEditor} from '../ui/scope-editor.js';
import {MedsyntaxWarningsView} from '../ui/warnings-view.js';
import {clearQuery, editorHost, scopeEditor, setEditMode, updateTitle} from './editor.js';

/** @import {ToItemPayloads, ToItemType} from '../infra/protocol.js' */

/**
 * What the keyboard module does for the input of an empty item (see emptyInput below).
 * @typedef {object} EmptyInputHooks
 * @property {() => void} onFocus
 * @property {() => boolean} mayFocus
 */

// The query box shows only while it has the focus, and when there is nothing to visualise.
/** The query box: always in the EDITOR. */
export const queryBoxElement = /** @type {HTMLTextAreaElement} */ (document.getElementById('query-input1'));
export let queryBoxFocused = false;
let queryBoxOpen = false;

// What the keyboard module (item-keyboard.js, which imports this one) does for the input of an empty item, passed
// in by main.js: onFocus (its edit ends on the item itself) and mayFocus (false while another item has a scope edit
// open: then it asks the WORKSPACE). Set in setUpItem.
/** @type {EmptyInputHooks} */
let emptyInput = {onFocus: () => {}, mayFocus: () => true};

const queryBoxFitsByCss = CSS.supports('field-sizing', 'content');

/** The query box as high as its text. Only for a browser without CSS field-sizing (iframe.css). */
function fitQueryBox() {
    if (queryBoxFitsByCss || queryBoxElement.hidden) {
        return;
    }
    const {style} = queryBoxElement;
    style.setProperty('--query-box-height', '0');
    const borders = queryBoxElement.offsetHeight - queryBoxElement.clientHeight;
    style.setProperty('--query-box-height', queryBoxElement.scrollHeight + borders + 'px');
}

// An empty item has no query box, but the input of a scope edit (scopeEditor.createInput), in the visualisation:
// Enter confirms, Escape, Tab or a click outside cancels. Emptying the query box itself keeps the box until
// it is left.
/** Shows or hides the query box, the visualisation and the input of an empty item. */
export function updateQueryView() {
    const isEmpty = queryBoxElement.value.trim() === '';
    if (isEmpty && !queryBoxFocused) {
        queryBoxOpen = false;
    }
    const showEmptyInput = isEmpty && !queryBoxFocused;
    queryBoxElement.hidden = !(queryBoxOpen || MedsyntaxWarningsView.structureIsBroken());
    fitQueryBox();
    const target = /** @type {HTMLElement} */ (document.getElementById('medsyntax-target1'));
    target.hidden = isEmpty && !showEmptyInput;
    if (showEmptyInput && !scopeEditor.input()) {
        const input = scopeEditor.createInput('');
        input.classList.add('empty-query-input');
        input.placeholder = 'Enter a query';
        input.setAttribute('aria-label', 'Query');
        // A scope edit of the whole item: it ends on the item itself (item-keyboard.js).
        input.addEventListener('focusin', () => {
            emptyInput.onFocus();
            // Only one scope edit in the WORKSPACE (item-keyboard.js): it waits while another item has one.
            if (!emptyInput.mayFocus()) {
                input.blur();
            }
        });
        // Typing in it starts the edit too. Text can come in without a focusin (found by Bombadil: two empty items
        // with text), so the guard is also asked when text comes in, and the text is taken out again before
        // anything else sees it. Not on beforeinput: text from an input method (or Chrome's DevTools protocol)
        // can't be cancelled there.
        input.addEventListener('input', (event) => {
            if (input.value.trim() !== '' && !emptyInput.mayFocus()) {
                event.stopImmediatePropagation();
                input.value = '';
                input.blur();
            }
        }, true);
        // In place of the visualisation: a cancelled edit has just rendered the empty query, as an empty line that would
        // make the item higher than a new one (found by Bombadil).
        target.replaceChildren(input);
        MedsyntaxScopeEditor.fitTextarea(input, true, $(target).width());
    }
}

/**
 * The input of an empty item, or null.
 * @returns {HTMLTextAreaElement | null}
 */
export function emptyQueryInput() {
    return document.querySelector('#dynamic-input.empty-query-input');
}

/** Opens the query box, or for an empty item focuses its input. */
export function openQueryBox() {
    if (queryBoxElement.value.trim() === '' && !queryBoxFocused) {
        updateQueryView();
        // updateQueryView has just made it, if it wasn't there.
        /** @type {HTMLTextAreaElement} */ (emptyQueryInput()).focus();
        return;
    }
    queryBoxOpen = true;
    updateQueryView();
    queryBoxElement.focus();
}

// The item's title, or its number if it has none
let itemNumber = 1;

/**
 * The item's title, or "Query <number>".
 * @returns {string}
 */
export function itemLabel() {
    return /** @type {HTMLInputElement} */ (document.getElementById('query-title1')).value.trim()
        || 'Query ' + itemNumber;
}

// What else follows a change of the item's label (its number or title): the label of its tree (main.js passes
// updateTreeLabel of item-keyboard.js). Set in setUpItem.
/** @type {() => void} */
let afterLabelChange = () => {};

// Only in an item (hosts/workspace-host.js). afterLabelChange: what else follows a change of its label; emptyInput:
// {onFocus, mayFocus} for the input of an empty item.
/**
 * Only in an item: its query view and messages.
 * @param {{afterLabelChange: () => void, emptyInput: EmptyInputHooks}} options
 */
export const setUpItem = ({afterLabelChange: followUp, emptyInput: emptyInputHooks}) => editorHost.setUpItem(() => {
    afterLabelChange = followUp;
    emptyInput = emptyInputHooks;

    // The user can be typing in the query box already, before the modules had loaded.
    queryBoxFocused = document.activeElement === queryBoxElement;
    queryBoxOpen = queryBoxFocused;

    queryBoxElement.addEventListener('focusin', () => {
        queryBoxFocused = true;
        queryBoxOpen = true;
        updateQueryView();
    });
    queryBoxElement.addEventListener('focusout', () => {
        queryBoxFocused = false;
        // Hiding the box moves what is below it, in the whole WORKSPACE. So the WORKSPACE says when.
        editorHost.send('queryBoxLeft', null);
    });

    // Each render fits it too (updateQueryView), but not while an input method composes a character.
    queryBoxElement.addEventListener('input', fitQueryBox);
    window.addEventListener('resize', fitQueryBox);

    new ResizeObserver(() => editorHost.send('itemResized', null)).observe(document.body, {box: 'border-box'});

    document.addEventListener('pointerdown', () => editorHost.send('pointerState', true), true);
    document.addEventListener('pointerup', () => editorHost.send('pointerState', false), true);
    document.addEventListener('pointercancel', () => editorHost.send('pointerState', false), true);

    // Messages from the WORKSPACE (only from the parent, and our own origin: protocol.js)
    /**
     * @template {ToItemType} T
     * @param {T} type
     * @param {(payload: ToItemPayloads[T]) => void} handler
     */
    const onMessage = (type, handler) => MedsyntaxProtocol.onWorkspaceMessage(window, type, handler);
    onMessage('itemState', (state) => {
        itemNumber = state.number;
        document.documentElement.style.setProperty('--item-color', state.color);
        document.documentElement.dataset.theme = state.theme;
        afterLabelChange();
        MedsyntaxTimingMarks.end(window, 'itemState');
    });
    onMessage('setTitle', (title) => {
        // The title field is in the card header; the one here is hidden.
        /** @type {HTMLInputElement} */ (document.getElementById('query-title1')).value = title;
        updateTitle('query-title1');
        afterLabelChange();
    });
    onMessage('editQuery', () => openQueryBox());
    onMessage('clearQuery', () => {
        clearQuery();
        // It may have removed an open scope edit, whose focusout may not fire.
        setEditMode(false);
    });
    onMessage('hideQueryBox', () => {
        if (!queryBoxFocused) {
            queryBoxOpen = false;
            updateQueryView();
        }
    });
});
