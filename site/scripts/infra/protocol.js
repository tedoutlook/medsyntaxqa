// The messages between the WORKSPACE and its items (EDITORs with ?ws=<id>): every type and payload, in one place.
// Loaded by both pages: by the EDITOR before editor.js, by the WORKSPACE before workspace.js. No DOM; in Node,
// tests load it with vm.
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

const MedsyntaxProtocol = (() => {
    const types = (...names) => Object.freeze(Object.fromEntries(names.map((name) => [name, name])));
    const toWorkspace = types('updateUrl', 'setEditMode', 'moveFocus', 'centerItem', 'selectNumber', 'focusTitle',
        'queryBoxLeft', 'pointerState', 'itemResized');
    const toItem = types('focusItem', 'itemState', 'references', 'setTitle', 'hideQueryBox', 'editQuery',
        'clearQuery');

    const indexSeparator = '%index%';

    // A message of a known type; a typo in a type is an error, not a message nobody answers.
    function message(type, payload) {
        if (!(type in toWorkspace) && !(type in toItem)) {
            throw new Error('Unknown message type: ' + type);
        }
        return {status: 'success', type, payload};
    }

    // Post a message to `target` (a window), for our own origin only. An unknown type is logged and not sent, so the
    // code that sends it keeps running (unit/protocol.test.js checks the types in the sources).
    function post(target, origin, type, payload) {
        if (!(type in toWorkspace) && !(type in toItem)) {
            console.error('Unknown message type, not sent: ' + type);
            return false;
        }
        target.postMessage(message(type, payload), origin);
        return true;
    }

    function updateUrlPayload(id, queryString) {
        return id + indexSeparator + queryString;
    }

    // {id, queryString} of an updateUrl payload. The id is a string.
    function parseUpdateUrlPayload(payload) {
        const text = String(payload);
        const at = text.indexOf(indexSeparator);
        return at === -1
            ? {id: text, queryString: ''}
            : {id: text.slice(0, at), queryString: text.slice(at + indexSeparator.length)};
    }

    // Whether event is a message of ours from `source`, for `ownWindow`: from its origin, with a known type of
    // `direction` (toItem or toWorkspace). Messages of other scripts (iframe-resizer) are no messages of ours.
    function isMessage(event, ownWindow, source, direction) {
        return event.origin === ownWindow.location.origin && event.source === source
            && Boolean(event.data) && typeof event.data === 'object' && event.data.type in direction;
    }

    // In an item: call handler(payload) for every message of `type` from the WORKSPACE (the parent window).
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
