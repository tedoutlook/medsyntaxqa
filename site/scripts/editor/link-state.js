// The EDITOR's state in its link: the query (query) and its title (querytitle), compressed with LZString
// (a global). It is after the # (never sent to the server, so no length gives a 414 or 431); links from before
// December 2026 have it in the query string (stateInLink). No DOM: everything else comes from the window and the host
// (hosts/) passed in.
//
// stateInLink(location)  the part of a link that holds the state, without its ? or #: after the # when that has a
//                        query or querytitle, or else the query string (older links, and a # added to one: #top).
//                        The one place that decides it, also for hosts/standalone-host.js.
//
// create(win, host) →
//   read(name)     the text of a parameter of the link ('' for none or a broken one)
//   save(name, text)  the text changed: the host writes it to the link, or sends it to the WORKSPACE
//   clear(name)    the parameter becomes empty
//   restore(show)  Back or Forward changed the link: calls show({query, title}), and what that saves is not written,
//                  so the history stays

/** @import {EditorHost} from '../hosts/standalone-host.js' */

/**
 * The EDITOR's state in its link (the list above).
 * @typedef {object} LinkState
 * @property {(name: string) => string} read
 * @property {(name: string, text: string) => void} save
 * @property {(name: string) => void} clear
 * @property {(show: (state: {query: string, title: string}) => void) => void} restore
 */

export const MedsyntaxLinkState = (() => {
    // A parameter of part of a URL (its query string, or its # and what follows), or null. Not URLSearchParams:
    // malformed percent-encoding gives '', so start-up goes on.
    /**
     * @param {string} url
     * @param {string} name
     * @returns {string | null}
     */
    function urlParam(url, name) {
        const results = new RegExp('[?&#]' + name + '(=([^&#]*)|&|#|$)').exec(url);
        if (!results) {
            return null;
        }
        try {
            return decodeURIComponent((results[2] || '').replace(/\+/g, ' '));
        } catch (error) {
            if (error instanceof URIError) {
                return '';
            }
            throw error;
        }
    }

    /**
     * The part of a link that holds the state, without its ? or #.
     * @param {{hash?: string, search?: string}} location
     * @returns {string}
     */
    function stateInLink(location) {
        const hash = (location.hash || '').slice(1);
        return /(^|&)query(title)?(=|&|$)/.test(hash) ? hash : (location.search || '').replace(/^\?/, '');
    }

    /**
     * The link state of the EDITOR in win.
     * @param {Window} win
     * @param {EditorHost} host
     * @returns {LinkState}
     */
    function create(win, host) {
        // The last state saved (URLSearchParams); the link can be behind it
        /** @type {URLSearchParams | null} */
        let latest = null;
        let restoring = false;

        /** @param {string} name */
        function read(name) {
            const value = urlParam('?' + stateInLink(win.location), name);
            return LZString.decompressFromEncodedURIComponent(value || '') || '';
        }

        /**
         * @param {string} name
         * @param {string} value
         */
        function set(name, value) {
            // The link can be behind the last state: the host knows where to start from.
            const queryParams = host.linkParams(latest);
            queryParams.set(name, value);
            if (latest && latest.toString() === queryParams.toString()) {
                return;
            }
            latest = queryParams;
            if (!restoring) {
                host.saveLink(queryParams);
            }
        }

        return {
            read,
            save(name, text) {
                set(name, LZString.compressToEncodedURIComponent(text));
            },
            clear(name) {
                set(name, '');
            },
            restore(show) {
                host.dropPendingLink();
                const state = {query: read('query'), title: read('querytitle')};
                restoring = true;
                try {
                    show(state);
                } finally {
                    restoring = false;
                    latest = host.linkParams(null);
                }
            },
        };
    }

    return {create, stateInLink};
})();
