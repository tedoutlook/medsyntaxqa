// The direct calls between the WORKSPACE and its items (EDITORs with ?ws=<id>): every one of them, in one place. Only
// for what needs an answer at once, or must be done before the next line runs; everything else is a message
// (protocol.js). Used by both pages. No DOM; gets its windows passed in.
//
// Each page offers one object on its own window, and the other page asks for it here each time it needs it: an item
// that loads again has a new one.
//
// What an item offers (offerItem), at the very end of its start-up. An item without it is not ready: the WORKSPACE
// changes its query string instead, and loads it again if its start-up failed (repairItem in workspace.js).
//   queryString()             the item's newest state, without ws, also if its updateUrl message is still on its way;
//                             null if it has not saved any yet
//   hasOpenScopeEdit()        whether it has an unfinished scope edit; the blank input of an empty item is none
//   settleScopeEdit(choice)   'accept' or 'discard' that edit, or anything else to keep editing. Returns whether it is
//                             closed; if not, the focus is back in it.
//   resumeScopeEdit()         start the scope edit that waits (askBeforeScopeEdit)
//   cancelPendingScopeEdit()  forget the scope edit that waits
//   renumberItemReferences(mapping, from, to)  the item numbers change, or the database (ids or null)
//
// What the WORKSPACE offers (offerWorkspace), before it makes its items. itemWindow: the item that calls.
//   otherScopeEditIsOpen(itemWindow)  whether another item has an unfinished scope edit
//   askBeforeScopeEdit(itemWindow)    ask the user about that one; then calls the item's resumeScopeEdit or
//                                     cancelPendingScopeEdit

/**
 * What an item offers (the list above).
 * @typedef {object} ItemCalls
 * @property {() => string | null} queryString
 * @property {() => boolean} hasOpenScopeEdit
 * @property {(choice: string) => boolean} settleScopeEdit
 * @property {() => void} resumeScopeEdit
 * @property {() => void} cancelPendingScopeEdit
 * @property {(mapping: Record<string, string>, from?: string | null, to?: string | null) => void}
 *     renumberItemReferences
 */
/**
 * What the WORKSPACE offers (the list above).
 * @typedef {object} WorkspaceCalls
 * @property {(itemWindow: Window) => boolean} otherScopeEditIsOpen
 * @property {(itemWindow: Window) => void} askBeforeScopeEdit
 */

export const MedsyntaxDirectCalls = (() => {
    /** @type {ReadonlyArray<keyof ItemCalls>} */
    const itemCalls = Object.freeze(['queryString', 'hasOpenScopeEdit', 'settleScopeEdit', 'resumeScopeEdit',
        'cancelPendingScopeEdit', 'renumberItemReferences']);
    /** @type {ReadonlyArray<keyof WorkspaceCalls>} */
    const workspaceCalls = Object.freeze(['otherScopeEditIsOpen', 'askBeforeScopeEdit']);

    /**
     * Exactly these calls: a missing or misspelt one is an error at the start-up, not when it is first needed.
     * @template {object} C
     * @param {ReadonlyArray<string>} names
     * @param {C} calls
     * @returns {Readonly<C>}
     */
    function checked(names, calls) {
        const wrong = [...names.filter((name) => typeof (/** @type {Record<string, unknown>} */ (calls))[name] !== 'function'),
            ...Object.keys(calls).filter((name) => !names.includes(name))];
        if (wrong.length) {
            throw new Error('Missing or unknown direct calls: ' + wrong.join(', '));
        }
        return Object.freeze({...calls});
    }

    /**
     * Offer the item's calls on its window.
     * @param {Window} ownWindow
     * @param {ItemCalls} calls
     */
    function offerItem(ownWindow, calls) {
        ownWindow.medsyntaxItemCalls = checked(itemCalls, calls);
    }

    /**
     * Offer the WORKSPACE's calls on its window.
     * @param {Window} ownWindow
     * @param {WorkspaceCalls} calls
     */
    function offerWorkspace(ownWindow, calls) {
        ownWindow.medsyntaxWorkspaceCalls = checked(workspaceCalls, calls);
    }

    /**
     * The calls of the item in this window, or null: not ready, or (no window) its iframe is not in the page.
     * @param {Window | null | undefined} itemWindow
     * @returns {Readonly<ItemCalls> | null}
     */
    function ofItem(itemWindow) {
        return (itemWindow && itemWindow.medsyntaxItemCalls) || null;
    }

    /**
     * The calls of the WORKSPACE in this window, or null if it is no WORKSPACE.
     * @param {Window} workspaceWindow
     * @returns {Readonly<WorkspaceCalls> | null}
     */
    function ofWorkspace(workspaceWindow) {
        return workspaceWindow.medsyntaxWorkspaceCalls || null;
    }

    return {itemCalls, workspaceCalls, offerItem, offerWorkspace, ofItem, ofWorkspace};
})();
