// An EDITOR embedded in the WORKSPACE (?ws=<id>), called an item: what it shows, and its messages.
// Does nothing in an EDITOR that is opened directly.

// Send a message to the WORKSPACE (not to ourselves, when the item is opened outside of it).
function sendToWorkspace(type, payload) {
    if (ws && window.parent !== window) {
        window.parent.postMessage({status: 'success', type, payload}, window.location.origin);
    }
}

// The query box shows only while it has the focus, and when there is nothing to visualise.
const queryBoxElement = document.getElementById('query-input1');
let queryBoxFocused = false;
let queryBoxOpen = false;

// Unbalanced brackets or quotes
function queryHasError() {
    return [warningBracketOpenElementId, warningBracketCloseElementId, warningSquareBracketOpenElementId,
        warningSquareBracketCloseElementId, warningQuotesElementId]
        .some((id) => !document.getElementById(id).hidden);
}

// An empty item has no query box, but the input of a scope edit (createDynamicInput), in the visualisation:
// Enter confirms, Escape, Tab or a click outside cancels. Emptying the query box itself keeps the box until
// it is left.
function updateQueryView() {
    const isEmpty = queryBoxElement.value.trim() === '';
    if (isEmpty && !queryBoxFocused) {
        queryBoxOpen = false;
    }
    const showEmptyInput = isEmpty && !queryBoxFocused;
    queryBoxElement.hidden = !(queryBoxOpen || queryHasError());
    const target = document.getElementById('medsyntax-target1');
    target.hidden = isEmpty && !showEmptyInput;
    if (showEmptyInput && !document.getElementById('dynamic-input')) {
        const input = createDynamicInput('');
        input.classList.add('empty-query-input');
        input.placeholder = 'Enter a query';
        input.setAttribute('aria-label', 'Query');
        // A scope edit of the whole item: it ends on the item itself (item-keyboard.js).
        input.addEventListener('focusin', () => {
            editedPath = [];
            // Only one scope edit in the WORKSPACE (item-keyboard.js): it waits while another item has one.
            if (!emptyInputMayFocus()) {
                input.blur();
            }
        });
        target.append(input);
        textAreaAdjust(input, true, $(target).width());
    }
}

function emptyQueryInput() {
    return document.querySelector('#dynamic-input.empty-query-input');
}

function openQueryBox() {
    if (queryBoxElement.value.trim() === '' && !queryBoxFocused) {
        updateQueryView();
        emptyQueryInput().focus();
        return;
    }
    queryBoxOpen = true;
    updateQueryView();
    queryBoxElement.focus();
}

// The item's title, or its number if it has none
let itemNumber = 1;

function itemLabel() {
    return document.getElementById('query-title1').value.trim() || 'Query ' + itemNumber;
}

if (ws) {
    document.addEventListener('medsyntax:rendered', updateQueryView);
    $(document).ready(updateQueryView);

    queryBoxElement.addEventListener('focusin', () => {
        queryBoxFocused = true;
        queryBoxOpen = true;
        updateQueryView();
    });
    queryBoxElement.addEventListener('focusout', () => {
        queryBoxFocused = false;
        // Hiding the box moves what is below it, in the whole WORKSPACE. So the WORKSPACE says when.
        sendToWorkspace('queryBoxLeft', null);
    });

    new ResizeObserver(() => sendToWorkspace('itemResized', null)).observe(document.body, {box: 'border-box'});

    document.addEventListener('pointerdown', () => sendToWorkspace('pointerState', true), true);
    document.addEventListener('pointerup', () => sendToWorkspace('pointerState', false), true);
    document.addEventListener('pointercancel', () => sendToWorkspace('pointerState', false), true);

    window.addEventListener('message', (event) => {
        // Only the WORKSPACE, from our own origin.
        if (event.origin !== window.location.origin || event.source !== window.parent || !event.data) {
            return;
        }
        if (event.data.type === 'itemState') {
            itemNumber = event.data.payload.number;
            document.documentElement.style.setProperty('--item-color', event.data.payload.color);
            document.documentElement.dataset.theme = event.data.payload.theme;
            updateTreeLabel();
        }
        if (event.data.type === 'focusItem') {
            selectTopNode();
        }
        if (event.data.type === 'setTitle') {
            // The title field is in the card header; the one here is hidden.
            document.getElementById('query-title1').value = event.data.payload;
            updateTitle('query-title1');
            updateTreeLabel();
        }
        // The WORKSPACE sends these on the iframe's load event, which can come before the start-up in
        // editor.js (a jQuery ready handler) has put the query of the link in the box. $(…) runs them after it.
        if (event.data.type === 'editQuery') {
            $(openQueryBox);
        }
        if (event.data.type === 'clearQuery') {
            $(() => {
                clearButtonFunc();
                // It may have removed an open scope edit, whose focusout may not fire.
                setEditMode(false);
            });
        }
        if (event.data.type === 'hideQueryBox' && !queryBoxFocused) {
            queryBoxOpen = false;
            updateQueryView();
        }
    });
}
