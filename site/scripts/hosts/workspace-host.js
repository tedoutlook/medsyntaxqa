// The host of an item: an EDITOR embedded in the WORKSPACE (?ws=<id>). The same interface as
// hosts/standalone-host.js, where it is described. Everything comes from the window, the item's id and the
// protocol (infra/protocol.js) passed in.

const MedsyntaxWorkspaceHost = (() => {
    function create(win, id, protocol) {
        const workspace = win.parent;

        return {
            // The item's newest state: the link of the iframe can be behind it (Safari refuses some changes).
            linkParams() {
                return new URLSearchParams(typeof win.itemQueryString === 'string'
                    ? win.itemQueryString : win.location.search);
            },
            saveLink(queryParams) {
                while (queryParams.get('ws') != null) {
                    queryParams.delete('ws');
                }
                // The WORKSPACE reads this itself (itemQueryString in workspace.js), before the message arrives.
                win.itemQueryString = queryParams.toString();
                // Only replace: an item must not add to the browser history of the WORKSPACE.
                try {
                    win.history.replaceState(null, null, '?ws=' + encodeURIComponent(id) + '&' + win.itemQueryString);
                } catch (error) {
                    // Safari allows 100 changes in 10 seconds; the WORKSPACE keeps the state.
                }
                // Also to ourselves when opened with ws outside the WORKSPACE (editor-embedded.spec.ts records them).
                protocol.post(workspace, win.location.origin, 'updateUrl',
                    protocol.updateUrlPayload(id, queryParams.toString()));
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
                    protocol.post(workspace, win.location.origin, type, payload);
                }
            },
            // Only one scope edit in the WORKSPACE (workspace/unfinished-edit.js). These need an answer at once,
            // so they are direct calls, not messages (architecture-plan.md, Open points).
            otherScopeEditIsOpen() {
                return workspace !== win && typeof workspace.otherScopeEditIsOpen === 'function'
                    && workspace.otherScopeEditIsOpen(win);
            },
            askBeforeScopeEdit() {
                workspace.askBeforeScopeEdit(win);
            },
            // The look of an item: iframe.css (the class ws-embedded on <html> is set in the head of the EDITOR).
            // editor.js calls this at the end of its start-up, so item-references.js reads the class ws-iframe-body
            // as "the start-up has finished".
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
