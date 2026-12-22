// An EDITOR opened directly: no button runs while a scope edit is open. The click waits, and a dialog asks
// what to do with the edit: accept it (as Enter), discard it (as a click outside), or keep editing. After
// accept or discard the button runs. In the WORKSPACE the WORKSPACE asks, for all its items, so only opened
// directly (hosts/standalone-host.js).

import {editorHost, scopeEditor} from './editor.js';

/** Only opened directly: the dialog about an unfinished scope edit. */
export const setUpUnfinishedEdit = () => editorHost.setUpStandalone(() => {
    const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('unfinished-edit'));
    /** @type {HTMLButtonElement | null} */
    let waitingButton = null;
    /** @type {HTMLButtonElement | null} */
    let replayedButton = null;

    function focusScopeEdit() {
        const input = scopeEditor.input();
        if (input) {
            input.focus();
        }
    }

    /** @param {HTMLButtonElement} button */
    function runButton(button) {
        replayedButton = button;
        button.click();
        replayedButton = null;
    }

    // Before every other click handler, also those of the button itself.
    document.addEventListener('click', (event) => {
        // The target can be the document, which has no closest.
        const target = /** @type {Partial<Element> | null} */ (event.target);
        const button = target && target.closest && target.closest('button');
        if (!button || button === replayedButton || dialog.contains(button)
            || !scopeEditor.input()) {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        waitingButton = button;
        dialog.returnValue = '';
        dialog.showModal();
    }, true);

    // The choice is the value of the button that closed it; Escape leaves it empty: keep editing.
    dialog.addEventListener('close', () => {
        const button = waitingButton;
        waitingButton = null;
        if (dialog.returnValue === 'accept') {
            scopeEditor.confirm();
        } else if (dialog.returnValue === 'discard') {
            scopeEditor.cancel();
        }
        if (scopeEditor.input()) { // keep editing, or an edit that can't be accepted
            focusScopeEdit();
        } else if (button) {
            runButton(button);
        }
    });
});
