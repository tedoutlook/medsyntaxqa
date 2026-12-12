// The WORKSPACE's link: its items, its database choice and its view, in the query string of its URL. No DOM;
// it uses LZString (third-party/lzstring.js, a global) and only the window passed to createLinkWriter.
//
// The link holds:
//   <position, 9 digits>iframequery  each item's EDITOR query string (without ws), compressed with LZString,
//                                    position from 0. A leading & in it (older links) is dropped.
//   db=<id>                          the database choice; left out for none
//   view=minimal                     the minimal view; left out for full
// Every other parameter is kept as it is. Links from before db and view open as they always did.
//
//   decompress(value)                    an LZString value → text ('' for none or a broken one)
//   compress(text)                       text → an LZString value for a link
//   param(queryString, name)             a parameter of a query string, decompressed
//   withParam(queryString, name, text)   the query string with that parameter compressed and set
//   queryStringsFromLink(search)         the items' query strings in a link, in order
//   linkParam(search, name)              a plain parameter of a link (db, view), or null
//   workspaceSearch(search, state)       the link for {queryStrings, database, view}, keeping other parameters
//   createLinkWriter(win)                write(state): replaces the link, retrying after the limit of Safari (an
//                                        exception) or Chrome (the link stays as it was)

export const MedsyntaxUrlState = (() => {
    const padLength = 9;
    const itemKeySuffix = 'iframequery';
    const itemKeyPattern = new RegExp('^[0-9]{' + padLength + '}' + itemKeySuffix);
    // Safari allows 100 changes in 10 seconds.
    const retryDelay = 1000;

    function decompress(value) {
        return (value && LZString.decompressFromEncodedURIComponent(value)) || '';
    }

    function compress(text) {
        return LZString.compressToEncodedURIComponent(text);
    }

    function param(queryString, name) {
        return decompress(new URLSearchParams(queryString).get(name));
    }

    function withParam(queryString, name, text) {
        const params = new URLSearchParams(queryString);
        params.set(name, compress(text));
        return params.toString();
    }

    function itemKey(position) {
        return String(position).padStart(padLength, '0') + itemKeySuffix;
    }

    function queryStringsFromLink(search) {
        return [...new URLSearchParams(search).entries()]
            .filter(([key]) => itemKeyPattern.test(key))
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, value]) => decompress(value).replace(/^&/, ''));
    }

    function linkParam(search, name) {
        return new URLSearchParams(search).get(name);
    }

    // database: an id or null; view: 'minimal' or anything else for full
    function workspaceSearch(search, {queryStrings, database, view}) {
        const params = new URLSearchParams(search);
        [...params.keys()].filter((key) => key.includes(itemKeySuffix)).forEach((key) => params.delete(key));
        queryStrings.forEach((queryString, position) => params.set(itemKey(position), compress(queryString)));
        if (database) {
            params.set('db', database);
        } else {
            params.delete('db');
        }
        if (view === 'minimal') {
            params.set('view', 'minimal');
        } else {
            params.delete('view');
        }
        params.sort();
        return '?' + params.toString();
    }

    const withoutQuestionMark = (search) => search.replace(/^\?/, '');

    function createLinkWriter(win) {
        let retry = null;
        let latest = null;

        // Safari refuses a change after its limit with an exception. Chrome (200 changes in 10 seconds) ignores it
        // without one, so the link is checked too.
        function writeLatest() {
            win.clearTimeout(retry);
            const search = workspaceSearch(win.location.search, latest);
            let written = false;
            try {
                win.history.replaceState(null, null, search);
                written = withoutQuestionMark(win.location.search) === withoutQuestionMark(search);
            } catch (error) {
                written = false;
            }
            if (!written) {
                retry = win.setTimeout(writeLatest, retryDelay);
            }
        }

        return function write(state) {
            latest = state;
            writeLatest();
        };
    }

    return {padLength, decompress, compress, param, withParam, queryStringsFromLink, linkParam, workspaceSearch,
        createLinkWriter};
})();
