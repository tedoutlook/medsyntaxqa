// The host of an item: an EDITOR embedded in the WORKSPACE (?ws=<id>#<its EDITOR query string>; the state is after
// the #, so the server never gets it, whatever its length. Opened with it in the query string, ?ws=<id>&…, it reads it
// there). The same interface as hosts/standalone-host.js, where it is described. Everything comes from the window,
// the item's id, the protocol (infra/protocol.js) and the direct calls (infra/direct-calls.js) passed in.

/**
 * @import {MedsyntaxDirectCalls, WorkspaceCalls} from '../infra/direct-calls.js'
 * @import {MedsyntaxProtocol, Payloads} from '../infra/protocol.js'
 * @import {EditorHost} from './standalone-host.js'
 */

export const MedsyntaxWorkspaceHost = (() => {
    /**
     * The host of an item.
     * @param {Window} win
     * @param {string} id The item's id (ws).
     * @param {typeof MedsyntaxProtocol} protocol
     * @param {typeof MedsyntaxDirectCalls} directCalls
     * @returns {EditorHost}
     */
    function create(win, id, protocol, directCalls) {
        const workspace = win.parent;
        // The item's newest state, or null before the first one. The WORKSPACE reads it (queryString), before the
        // updateUrl message arrives.
        /** @type {string | null} */
        let queryString = null;

        return {
            // The item's newest state: the link of the iframe can be behind it (Safari refuses some changes).
            linkParams() {
                return new URLSearchParams(queryString !== null ? queryString
                    : win.location.hash ? win.location.hash.slice(1) : win.location.search);
            },
            saveLink(queryParams) {
                while (queryParams.get('ws') != null) {
                    queryParams.delete('ws');
                }
                queryString = queryParams.toString();
                // Only replace: an item must not add to the browser history of the WORKSPACE.
                try {
                    win.history.replaceState(null, '', '?ws=' + encodeURIComponent(id) + '#' + queryString);
                } catch (error) {
                    // Safari allows 100 changes in 10 seconds; the WORKSPACE keeps the state.
                }
                // Also to ourselves when opened with ws outside the WORKSPACE (editor-embedded.spec.ts records them).
                protocol.post(workspace, win.location.origin, 'updateUrl',
                    protocol.updateUrlPayload(id, queryString));
            },
            // The link is written at once (saveLink), and items never add to the history.
            flushLink() {},
            replaceStartLink() {},
            dropPendingLink() {},
            onHistoryChange() {},
            reportEditMode(editing) {
                protocol.post(workspace, win.location.origin, 'setEditMode', editing);
            },
            // Not to ourselves, when the item is opened outside of the WORKSPACE.
            send(type, payload) {
                if (workspace !== win) {
                    // The same payload type: TypeScript doesn't see it through the intersection Payloads.
                    protocol.post(workspace, win.location.origin, type, /** @type {Payloads[typeof type]} */ (payload));
                }
            },
            // Only one scope edit in the WORKSPACE (workspace/unfinished-edit.js). Outside of it there is no other.
            otherScopeEditIsOpen() {
                const calls = directCalls.ofWorkspace(workspace);
                return calls !== null && calls.otherScopeEditIsOpen(win);
            },
            // Only after otherScopeEditIsOpen said yes, so in the WORKSPACE.
            askBeforeScopeEdit() {
                /** @type {Readonly<WorkspaceCalls>} */ (directCalls.ofWorkspace(workspace)).askBeforeScopeEdit(win);
            },
            offerItemCalls(calls) {
                directCalls.offerItem(win, {...calls, queryString: () => queryString});
            },
            // The look of an item: iframe.css (the class ws-embedded on <html> is set in the head of the EDITOR).
            // editor.js calls this at the end of its start-up.
            startUp() {
                const document = win.document;
                document.body.classList.add('ws-iframe-body');
                if (!document.getElementById('iframeCss')) {
                    const link = document.createElement('link');
                    link.id = 'iframeCss';
                    link.rel = 'stylesheet';
                    link.type = 'text/css';
                    link.href = './iframe.css';
                    link.media = 'all';
                    document.head.appendChild(link);
                }
                this.reportEditMode(false);
            },
            setUpItem(setup) {
                setup();
            },
            setUpStandalone() {},
        };
    }

    return {create};
})();
