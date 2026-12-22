// The host of an EDITOR opened directly (without ?ws=<id>). Its state is after the # of its link
// (index.html#query=…); a link from before December 2026 has it in the query string, and the start-up's link moves it
// after the # (editor/link-state.js decides where it is: stateInLink). The EDITOR talks to its page through a host, so it
// doesn't need to know where it runs: hosts/workspace-host.js has the same interface, for an item of the WORKSPACE.
// editor.js chooses one (editorHost). No DOM of the EDITOR itself; everything comes from the window passed in.
//
// The interface (both hosts):
//   linkParams(latest)        URLSearchParams to change the link from (latest: the last state written, or null)
//   saveLink(queryParams)     the EDITOR's state changed: write it to the link, or send it to the WORKSPACE
//   flushLink()               write a link that waits, at once (after a finished action, before the link is used)
//   replaceStartLink()        the start-up's link, in place of the opened one (not as a Back step)
//   dropPendingLink()         forget a link that waits (Back and Forward)
//   onHistoryChange(restore)  call restore on Back and Forward (and, opened directly, a link that differs only
//                             after the #)
//   reportEditMode(editing)   a scope edit opened or closed
//   send(type, payload)       a message to the WORKSPACE (infra/protocol.js)
//   otherScopeEditIsOpen()    whether another item has a scope edit open
//   askBeforeScopeEdit()      ask the WORKSPACE about that other edit first
//   offerItemCalls(calls)     the item is ready: offer the WORKSPACE its direct calls (infra/direct-calls.js; the
//                             host adds queryString itself)
//   startUp()                 the end of the EDITOR's start-up
//   setUpItem(setup)          run setup only in an item
//   setUpStandalone(setup)    run setup only in an EDITOR opened directly

import {MedsyntaxLinkState} from '../editor/link-state.js';
import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';

/**
 * @import {ItemCalls} from '../infra/direct-calls.js'
 * @import {ToWorkspacePayloads, ToWorkspaceType} from '../infra/protocol.js'
 */

/**
 * Where the EDITOR runs: the interface of both hosts (the list above).
 * @typedef {object} EditorHost
 * @property {(latest?: URLSearchParams | null) => URLSearchParams} linkParams
 * @property {(queryParams: URLSearchParams) => void} saveLink
 * @property {() => void} flushLink
 * @property {() => void} replaceStartLink
 * @property {() => void} dropPendingLink
 * @property {(restore: () => void) => void} onHistoryChange
 * @property {(editing: boolean) => void} reportEditMode
 * @property {<T extends ToWorkspaceType>(type: T, payload: ToWorkspacePayloads[T]) => void} send
 * @property {() => boolean} otherScopeEditIsOpen
 * @property {() => void} askBeforeScopeEdit
 * @property {(calls: Omit<ItemCalls, 'queryString'>) => void} offerItemCalls
 * @property {() => void} startUp
 * @property {(setup: () => void) => void} setUpItem
 * @property {(setup: () => void) => void} setUpStandalone
 */

export const MedsyntaxStandaloneHost = (() => {
    // Not on every key: Safari allows 100 history changes in 10 seconds, and each step would be a Back step.
    // The link is written after this pause in typing, as one history entry: one Back step.
    const linkPause = 200;

    /**
     * The host of an EDITOR opened directly in win.
     * @param {Window} win
     * @returns {EditorHost}
     */
    function create(win) {
        // The link to write: its path and its state after the #, without a query string
        /** @type {string | null} */
        let pendingLink = null;
        /** @type {number | undefined} */
        let linkTimer;
        // The link shown last (opened, written or restored), and the one a popstate restored whose hashchange still
        // follows (onHistoryChange)
        let shownHref = win.location.href;
        /** @type {string | null} */
        let restoredHref = null;

        function writeLink() {
            win.clearTimeout(linkTimer);
            if (pendingLink === null) {
                return;
            }
            if (pendingLink === win.location.pathname + win.location.hash && !win.location.search) {
                pendingLink = null;
                MedsyntaxTimingMarks.cancel(win, 'link');
                return;
            }
            try {
                win.history.pushState(null, '', pendingLink);
                pendingLink = null;
                shownHref = win.location.href;
                MedsyntaxTimingMarks.end(win, 'link');
            } catch (error) {
                // The browser refused (too many changes): try again; the rendering goes on.
                linkTimer = win.setTimeout(writeLink, 1000);
            }
        }

        /** @type {EditorHost} */
        const host = {
            // The link can be behind (writeLink): start from the last state.
            linkParams(latest) {
                return new URLSearchParams(latest || MedsyntaxLinkState.stateInLink(win.location));
            },
            saveLink(queryParams) {
                pendingLink = win.location.pathname + '#' + queryParams.toString();
                // Timed from the last change to the link that is written (../infra/timing-marks.js)
                MedsyntaxTimingMarks.start(win, 'link', '', {restart: true});
                win.clearTimeout(linkTimer);
                linkTimer = win.setTimeout(writeLink, linkPause);
            },
            flushLink: writeLink,
            replaceStartLink() {
                win.clearTimeout(linkTimer);
                MedsyntaxTimingMarks.cancel(win, 'link');
                if (pendingLink !== null) {
                    try {
                        win.history.replaceState(null, '', pendingLink);
                        shownHref = win.location.href;
                    } catch (error) {
                        // refused: the link stays as it was opened
                    }
                    pendingLink = null;
                }
            },
            dropPendingLink() {
                win.clearTimeout(linkTimer);
                MedsyntaxTimingMarks.cancel(win, 'link');
                pendingLink = null;
            },
            // Back and Forward fire popstate, and then hashchange when the # changed: that is restored once. A link
            // that differs only after the # loads no page: its hashchange (with popstate, in most browsers) shows it.
            // Our own changes (pushState, replaceState) fire neither.
            onHistoryChange(restore) {
                /** @param {string} href */
                const hashOf = (href) => new URL(href).hash;
                win.addEventListener('popstate', () => {
                    const href = win.location.href;
                    restoredHref = hashOf(href) !== hashOf(shownHref) ? href : null;
                    shownHref = href;
                    restore();
                });
                win.addEventListener('hashchange', () => {
                    const href = win.location.href;
                    const alreadyRestored = href === restoredHref;
                    restoredHref = null;
                    shownHref = href;
                    if (!alreadyRestored) {
                        restore();
                    }
                });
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
