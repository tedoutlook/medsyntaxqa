// The messages between the WORKSPACE and its items (EDITORs with ?ws=<id>): every type and payload, in one place.
// Used by both pages. No DOM.
//
// A message is {status: 'success', type, payload}, posted with postMessage to our own origin. Both sides check that
// it comes from their own origin, and from the window it should come from (the parent, or one of their items).
//
// From an item to the WORKSPACE (toWorkspace):
//   updateUrl     '<id>%index%<the item's query string without ws>' (updateUrlPayload). Its numbers can be old by
//                 the time it arrives: the WORKSPACE reads the item's state itself.
//   setEditMode   true or false: a scope edit or the query box has the focus, or no longer
//   moveFocus     -1 or 1: Alt+Up or Alt+Down
//   centerItem    null: the keyboard selected the item's top node
//   selectNumber  {digit, inTree}: a digit typed outside a text field
//   focusTitle    null: T on the item
//   queryBoxLeft  null: the query box lost the focus; the WORKSPACE answers with hideQueryBox
//   pointerState  true or false: a pointer is down in the item, or no longer
//   itemResized   null: the item changed size
//
// From the WORKSPACE to an item (toItem):
//   focusItem     null: select the item's top node
//   itemState     {color, number, theme, database}: database is a databases.js id, or null
//   references    {references: {key: {color, ink, title, problem}}, warning}
//   setTitle      the title, from the field in the card header
//   hideQueryBox  null: hide the query box, unless it has the focus
//   editQuery     null: open the query box
//   clearQuery    null: clear the query

/**
 * The payload of each message from an item to the WORKSPACE (the list above).
 * @typedef {object} ToWorkspacePayloads
 * @property {string} updateUrl
 * @property {boolean} setEditMode
 * @property {-1 | 1} moveFocus
 * @property {null} centerItem
 * @property {{digit: string, inTree: boolean}} selectNumber The digit as the key gives it ('3').
 * @property {null} focusTitle
 * @property {null} queryBoxLeft
 * @property {boolean} pointerState
 * @property {null} itemResized
 */
/**
 * The payload of each message from the WORKSPACE to an item (the list above).
 * @typedef {object} ToItemPayloads
 * @property {null} focusItem
 * @property {ItemState} itemState
 * @property {ReferencesPayload} references
 * @property {string} setTitle
 * @property {null} hideQueryBox
 * @property {null} editQuery
 * @property {null} clearQuery
 */
/**
 * An item's look and database, from the WORKSPACE.
 * @typedef {{color: string, number: number, theme: string, database: string | null}} ItemState
 */
/**
 * An item's references with their look (key: as references.js reports it), and a warning ('' for none).
 * @typedef {{references: Record<string, ReferenceLook>, warning: string}} ReferencesPayload
 */
/**
 * A reference's chip: its item's colour, ink and title, or only its problem.
 * @typedef {{problem: string, color?: string, ink?: string, title?: string}} ReferenceLook
 */
/** @typedef {keyof ToWorkspacePayloads} ToWorkspaceType */
/**
 * A message to the WORKSPACE, by type: its payload follows from its type.
 * @typedef {{[T in ToWorkspaceType]: {status: 'success', type: T, payload: ToWorkspacePayloads[T]}}[ToWorkspaceType]}
 *     ToWorkspaceMessage
 */
/** @typedef {keyof ToItemPayloads} ToItemType */
/** @typedef {ToWorkspacePayloads & ToItemPayloads} Payloads */
/** @typedef {keyof Payloads} MessageType */
/**
 * A message as it is posted.
 * @template {MessageType} [T=MessageType]
 * @typedef {{status: 'success', type: T, payload: Payloads[T]}} Message
 */

export const MedsyntaxProtocol = (() => {
    /**
     * @template {string} N
     * @param {...N} names
     * @returns {Readonly<Record<N, N>>}
     */
    const types = (...names) => /** @type {Readonly<Record<N, N>>} */ (
        Object.freeze(Object.fromEntries(names.map((name) => [name, name]))));
    /** @type {Readonly<Record<ToWorkspaceType, ToWorkspaceType>>} */
    const toWorkspace = types('updateUrl', 'setEditMode', 'moveFocus', 'centerItem', 'selectNumber', 'focusTitle',
        'queryBoxLeft', 'pointerState', 'itemResized');
    /** @type {Readonly<Record<ToItemType, ToItemType>>} */
    const toItem = types('focusItem', 'itemState', 'references', 'setTitle', 'hideQueryBox', 'editQuery',
        'clearQuery');

    const indexSeparator = '%index%';

    /**
     * A message of a known type; a typo in a type is an error, not a message nobody answers.
     * @template {MessageType} T
     * @param {T} type
     * @param {Payloads[T]} payload
     * @returns {Message<T>}
     */
    function message(type, payload) {
        if (!(type in toWorkspace) && !(type in toItem)) {
            throw new Error('Unknown message type: ' + type);
        }
        return {status: 'success', type, payload};
    }

    // Post a message to `target` (a window), for our own origin only. An unknown type is logged and not sent, so the
    // code that sends it keeps running (unit/protocol.test.js checks the types in the sources).
    /**
     * Post a message (see above). Returns whether it was sent.
     * @template {MessageType} T
     * @param {Window} target
     * @param {string} origin
     * @param {T} type
     * @param {Payloads[T]} payload
     * @returns {boolean}
     */
    function post(target, origin, type, payload) {
        if (!(type in toWorkspace) && !(type in toItem)) {
            console.error('Unknown message type, not sent: ' + type);
            return false;
        }
        target.postMessage(message(type, payload), origin);
        return true;
    }

    /**
     * The payload of updateUrl.
     * @param {string | number} id
     * @param {string} queryString
     * @returns {string}
     */
    function updateUrlPayload(id, queryString) {
        return id + indexSeparator + queryString;
    }

    /**
     * {id, queryString} of an updateUrl payload. The id is a string.
     * @param {unknown} payload
     * @returns {{id: string, queryString: string}}
     */
    function parseUpdateUrlPayload(payload) {
        const text = String(payload);
        const at = text.indexOf(indexSeparator);
        return at === -1
            ? {id: text, queryString: ''}
            : {id: text.slice(0, at), queryString: text.slice(at + indexSeparator.length)};
    }

    // Whether event is a message of ours from `source`, for `ownWindow`: from its origin, with a known type of
    // `direction` (toItem or toWorkspace). Messages of other scripts (iframe-resizer) are no messages of ours.
    /**
     * Whether event is a message of ours (see above).
     * @param {MessageEvent} event
     * @param {Window} ownWindow
     * @param {MessageEventSource | null} source
     * @param {Readonly<Record<string, string>>} direction
     * @returns {boolean}
     */
    function isMessage(event, ownWindow, source, direction) {
        return event.origin === ownWindow.location.origin && event.source === source
            && Boolean(event.data) && typeof event.data === 'object' && event.data.type in direction;
    }

    /**
     * In an item: call handler(payload) for every message of `type` from the WORKSPACE (the parent window).
     * @template {ToItemType} T
     * @param {Window} ownWindow
     * @param {T} type
     * @param {(payload: ToItemPayloads[T]) => void} handler
     */
    function onWorkspaceMessage(ownWindow, type, handler) {
        if (!(type in toItem)) {
            throw new Error('Unknown message type: ' + type);
        }
        ownWindow.addEventListener('message', (event) => {
            if (isMessage(event, ownWindow, ownWindow.parent, toItem) && event.data.type === type) {
                handler(event.data.payload);
            }
        });
    }

    return {toWorkspace, toItem, message, post, updateUrlPayload, parseUpdateUrlPayload, isMessage,
        onWorkspaceMessage};
})();
