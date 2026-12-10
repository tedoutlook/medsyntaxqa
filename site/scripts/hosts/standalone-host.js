// The host of an EDITOR opened directly (without ?ws=<id>). The EDITOR talks to its page through a host, so it
// doesn't need to know where it runs: hosts/workspace-host.js has the same interface, for an item of the WORKSPACE.
// editor.js chooses one (editorHost). No DOM of the EDITOR itself; everything comes from the window passed in.
//
// The interface (both hosts):
//   linkParams(latest)        URLSearchParams to change the link from (latest: the last state written, or null)
//   saveLink(queryParams)     the EDITOR's state changed: write it to the link, or send it to the WORKSPACE
//   flushLink()               write a link that waits, at once (after a finished action, before the link is used)
//   replaceStartLink()        the start-up's link, in place of the opened one (not as a Back step)
//   dropPendingLink()         forget a link that waits (Back and Forward)
//   onHistoryChange(restore)  call restore on Back and Forward
//   reportEditMode(editing)   a scope edit opened or closed
//   send(type, payload)       a message to the WORKSPACE (infra/protocol.js)
//   otherScopeEditIsOpen()    whether another item has a scope edit open
//   askBeforeScopeEdit()      ask the WORKSPACE about that other edit first
//   offerItemCalls(calls)     the item is ready: offer the WORKSPACE its direct calls (infra/direct-calls.js; the
//                             host adds queryString itself)
//   startUp()                 the end of the EDITOR's start-up
//   setUpItem(setup)          run setup only in an item
//   setUpStandalone(setup)    run setup only in an EDITOR opened directly

export const MedsyntaxStandaloneHost = (() => {
    // Not on every key: Safari allows 100 history changes in 10 seconds, and each step would be a Back step.
    // The link is written after this pause in typing, as one history entry: one Back step.
    const linkPause = 200;

    function create(win) {
        let pendingLink = null;
        let linkTimer = null;

        function writeLink() {
            win.clearTimeout(linkTimer);
            if (pendingLink === null) {
                return;
            }
            if (pendingLink === win.location.search) {
                pendingLink = null;
                return;
            }
            try {
                win.history.pushState(null, null, pendingLink);
                pendingLink = null;
            } catch (error) {
                // The browser refused (too many changes): try again; the rendering goes on.
                linkTimer = win.setTimeout(writeLink, 1000);
            }
        }

        const host = {
            // The link can be behind (writeLink): start from the last state.
            linkParams(latest) {
                return new URLSearchParams(latest || win.location.search);
            },
            saveLink(queryParams) {
                pendingLink = '?' + queryParams.toString();
                win.clearTimeout(linkTimer);
                linkTimer = win.setTimeout(writeLink, linkPause);
            },
            flushLink: writeLink,
            replaceStartLink() {
                win.clearTimeout(linkTimer);
                if (pendingLink !== null) {
                    try {
                        win.history.replaceState(null, null, pendingLink);
                    } catch (error) {
                        // refused: the link stays as it was opened
                    }
                    pendingLink = null;
                }
            },
            dropPendingLink() {
                win.clearTimeout(linkTimer);
                pendingLink = null;
            },
            onHistoryChange(restore) {
                win.addEventListener('popstate', restore);
            },
            reportEditMode() {},
            send() {},
            otherScopeEditIsOpen() {
                return false;
            },
            askBeforeScopeEdit() {},
            offerItemCalls() {},
            startUp() {},
            setUpItem() {},
            setUpStandalone(setup) {
                setup();
            },
        };

        // Before the page is left or hidden: a link that waits is written.
        win.addEventListener('pagehide', writeLink);
        win.document.addEventListener('visibilitychange', () => {
            if (win.document.visibilityState === 'hidden') {
                writeLink();
            }
        });
        return host;
    }

    return {create, linkPause};
})();
