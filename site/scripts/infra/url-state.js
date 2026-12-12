// The WORKSPACE's link: its items, its database choice and its view. No DOM; it uses LZString
// (third-party/lzstring.js, a global) and only the window passed to createLinkWriter.
//
// They are after the # of the link, which the browser never sends to the server: a server refuses a long query
// string (GitHub Pages above about 8 KB, server.js above 16 KB), and a WORKSPACE can hold long queries.
//   items=<value>     every item's EDITOR query string (without ws), in order, as one JSON array compressed once
//                     with LZString: each item an array of [name, text] pairs, with its query and querytitle as
//                     plain text (in the item's own query string they are compressed). Compressing each item, and
//                     its compressed texts again, made links 2 to 3 times longer.
//   db=<id>           the database choice; left out for none
//   view=minimal      the minimal view; left out for full
//
// Older links have them in the query string, and keep opening: <position, 9 digits>iframequery for each item
// (its EDITOR query string compressed with LZString, position from 0; a leading & in it is dropped), db and view.
// The first time the link is written they move after the #. Other parameters in the query string are kept.
//
//   decompress(value)                    an LZString value → text ('' for none or a broken one)
//   compress(text)                       text → an LZString value for a link
//   param(queryString, name)             a parameter of a query string, decompressed
//   withParam(queryString, name, text)   the query string with that parameter compressed and set
//   readLink(search, hash)               {queryStrings, database, view} of a link (database and view as they are
//                                        in it, or null)
//   workspaceLink(search, state)         {search, hash} of the link for {queryStrings, database, view}
//   createLinkWriter(win)                write(state): replaces the link, retrying after the limit of Safari (an
//                                        exception) or Chrome (the link stays as it was)

export const MedsyntaxUrlState = (() => {
    const padLength = 9;
    const itemKeySuffix = 'iframequery';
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

    // The parameters of an EDITOR query string that are compressed in it
    const compressedParams = ['query', 'querytitle'];
    const oldItemKey = new RegExp('^[0-9]{' + padLength + '}' + itemKeySuffix);

    // Older links: the items in the query string
    function oldQueryStrings(searchParams) {
        return [...searchParams.entries()]
            .filter(([key]) => oldItemKey.test(key))
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, value]) => decompress(value).replace(/^&/, ''));
    }

    function itemsValue(queryStrings) {
        return compress(JSON.stringify(queryStrings.map((queryString) => [...new URLSearchParams(queryString)]
            .map(([name, value]) => [name, compressedParams.includes(name) ? decompress(value) : value]))));
    }

    // A broken value gives no items.
    function queryStringsFromItems(value) {
        let items;
        try {
            items = JSON.parse(decompress(value));
        } catch (error) {
            return [];
        }
        if (!Array.isArray(items)) {
            return [];
        }
        return items.map((pairs) => {
            const params = new URLSearchParams();
            (Array.isArray(pairs) ? pairs : []).filter((pair) => Array.isArray(pair) && pair.length === 2)
                .forEach(([name, text]) => params.append(String(name),
                    compressedParams.includes(name) ? compress(String(text)) : String(text)));
            return params.toString();
        });
    }

    function readLink(search, hash) {
        const searchParams = new URLSearchParams(search);
        const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
        return {
            queryStrings: hashParams.has('items') ? queryStringsFromItems(hashParams.get('items'))
                : oldQueryStrings(searchParams),
            database: hashParams.get('db') ?? searchParams.get('db'),
            view: hashParams.get('view') ?? searchParams.get('view'),
        };
    }

    // database: an id or null; view: 'minimal' or anything else for full
    function workspaceLink(search, {queryStrings, database, view}) {
        const searchParams = new URLSearchParams(search);
        [...searchParams.keys()].filter((key) => key.includes(itemKeySuffix) || key === 'db' || key === 'view')
            .forEach((key) => searchParams.delete(key));
        const hashParams = new URLSearchParams();
        hashParams.set('items', itemsValue(queryStrings));
        if (database) {
            hashParams.set('db', database);
        }
        if (view === 'minimal') {
            hashParams.set('view', 'minimal');
        }
        const rest = searchParams.toString();
        return {search: rest ? '?' + rest : '', hash: '#' + hashParams.toString()};
    }

    function createLinkWriter(win) {
        let retry = null;
        let latest = null;

        // Safari refuses a change after its limit with an exception. Chrome (200 changes in 10 seconds) ignores it
        // without one, so the link is checked too.
        function writeLatest() {
            win.clearTimeout(retry);
            const link = workspaceLink(win.location.search, latest);
            let written = false;
            try {
                win.history.replaceState(null, null, win.location.pathname + link.search + link.hash);
                written = win.location.search === link.search && win.location.hash === link.hash;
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

    return {padLength, decompress, compress, param, withParam, readLink, workspaceLink, createLinkWriter};
})();
