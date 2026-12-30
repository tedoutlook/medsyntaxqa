// Counts visits and a few actions in our own Matomo, without cookies (product-development/MATOMO.md). Used by the
// EDITOR opened directly, the WORKSPACE and the privacy page (its opt-out). No DOM of its own: it gets its window
// passed in.
//
// Queries and titles are in the page's link, and the title is in document.title too. So nothing here may send
// location.href, document.title, or any text of the page: only the fixed texts of this file. That is why we don't load
// matomo.js, which reports the page's address by itself, but call Matomo's HTTP Tracking API.
//
//   setUp(win, page, config)   send the page view of 'EDITOR' or 'WORKSPACE', and from then on its actions
//   isMeasured(win, config)    whether visits to this address are counted at all
//   isOptedOut(win)            whether the user doesn't want to be counted, in this browser and at this address
//   setOptedOut(win, optOut)   keep that choice; false if the browser doesn't store it
//   browserRefuses(win)        whether the browser sends Do Not Track or Global Privacy Control
//
// Nothing is sent when Matomo's address is empty (off), from an address that isn't in `sites` (a local server, tests,
// other copies), after an opt-out, or with Do Not Track or Global Privacy Control on. A request that fails is
// forgotten: the pages never notice.

/**
 * An address we count, with its website in Matomo.
 * @typedef {object} MeasuredSite
 * @property {string} address Where the site is published, with a slash at the end.
 * @property {number} siteId The ID of its website in Matomo.
 */
/**
 * Where the counts go, and which addresses are counted.
 * @typedef {object} UsageConfig
 * @property {string} matomo Matomo's address, with a slash at the end; empty: count nothing.
 * @property {MeasuredSite[]} sites
 */
/**
 * A page whose visits and actions we count.
 * @typedef {'EDITOR' | 'WORKSPACE'} UsagePage
 */
/**
 * An action we count: an event on an element that matches the selector.
 * @typedef {{type: 'click' | 'change', selector: string, name: string}} UsageAction
 */

export const MedsyntaxUsage = (() => {
    // All of it is public. Emptying matomo is the way out: nothing is counted then (product-development/MATOMO.md).
    /** @type {UsageConfig} */
    const defaultConfig = {
        matomo: 'https://www.medsyntax.org/matomo/',
        sites: [
            {address: 'https://www.medsyntax.org/', siteId: 1},
            {address: 'https://medsyntax.org/', siteId: 1}, // the same site; it doesn't redirect
            {address: 'https://tedoutlook.github.io/medsyntaxqa/', siteId: 2},
        ],
    };

    const optOutKey = 'medsyntax-usage-opt-out';

    // Each page's name in Matomo, its path in the site, and its actions. They count what the user pressed, not whether
    // it succeeded. Only the name is sent: not which database, which file or what was copied.
    /** @type {Record<UsagePage, {title: string, path: string, actions: UsageAction[]}>} */
    const pages = {
        EDITOR: {
            title: 'MedSyntax',
            path: '',
            actions: [
                {type: 'click', selector: '#copy-query-button', name: 'copy query'},
                {type: 'click', selector: '#copy-link-button', name: 'copy link'},
                {type: 'click', selector: '#demo-button', name: 'demo'},
            ],
        },
        WORKSPACE: {
            title: 'MedSyntaxMulti',
            path: 'workspace/',
            actions: [
                {type: 'click', selector: '#add-first-item, [data-part="add"]', name: 'add query'},
                {type: 'click', selector: '[data-part="copy"]', name: 'copy query'},
                {type: 'click', selector: '[data-part="copy-full"]', name: 'copy full query'},
                {type: 'change', selector: '#database-choice', name: 'choose database'},
                {type: 'click', selector: '#export-dialog button[value="export"]', name: 'export'},
                {type: 'click', selector: '#import-dialog button:is([value="append"], [value="replace"], '
                    + '[value="import"])', name: 'import'},
            ],
        },
    };

    /**
     * The measured site this window is in; none when counting is off.
     * @param {Window} win
     * @param {UsageConfig} config
     */
    function measuredSite(win, config) {
        return config.matomo === '' ? undefined
            : config.sites.find(({address}) => win.location.href.startsWith(address));
    }

    /**
     * Whether visits to this address are counted at all, whatever the user chose.
     * @param {Window} win
     * @param {UsageConfig} [config]
     * @returns {boolean}
     */
    function isMeasured(win, config = defaultConfig) {
        return measuredSite(win, config) !== undefined;
    }

    /**
     * Whether the user doesn't want to be counted, in this browser and at this address.
     * @param {Window} win
     * @returns {boolean}
     */
    function isOptedOut(win) {
        try {
            return win.localStorage.getItem(optOutKey) === 'yes';
        } catch (error) {
            return false; // storage is blocked
        }
    }

    /**
     * Keeps the user's choice.
     * @param {Window} win
     * @param {boolean} optOut
     * @returns {boolean} Whether the choice is kept.
     */
    function setOptedOut(win, optOut) {
        try {
            if (optOut) {
                win.localStorage.setItem(optOutKey, 'yes');
            } else {
                win.localStorage.removeItem(optOutKey);
            }
            return true;
        } catch (error) {
            return false;
        }
    }

    /**
     * Whether the browser asks sites not to track.
     * @param {Window} win
     * @returns {boolean}
     */
    function browserRefuses(win) {
        const {doNotTrack, globalPrivacyControl} =
            /** @type {Navigator & {globalPrivacyControl?: boolean}} */ (win.navigator);
        return doNotTrack === '1' || globalPrivacyControl === true;
    }

    /**
     * The site another page linked from, without the page itself. Empty for our own pages: their links hold queries.
     * @param {Window} win
     */
    function otherOrigin(win) {
        try {
            const {origin} = new URL(win.document.referrer);
            return origin === win.location.origin || origin === 'null' ? '' : origin + '/';
        } catch (error) {
            return ''; // no referrer
        }
    }

    /** Six letters and digits: the page view its actions belong to. New at every load, so it follows nobody. */
    const pageViewId = () => Array.from({length: 6}, () => Math.floor(Math.random() * 36).toString(36)).join('');

    /**
     * Sends the page view, and from then on the page's actions.
     * @param {Window & typeof globalThis} win
     * @param {UsagePage} page
     * @param {UsageConfig} [config]
     */
    function setUp(win, page, config = defaultConfig) {
        const site = measuredSite(win, config);
        if (!site) {
            return;
        }
        const {title, path, actions} = pages[page];
        const pageView = pageViewId();

        /** @param {Record<string, string>} what */
        function send(what) {
            // Asked every time: the user can opt out in another tab.
            if (isOptedOut(win) || browserRefuses(win)) {
                return;
            }
            const parameters = new URLSearchParams({
                idsite: String(site?.siteId), rec: '1', apiv: '1', send_image: '0',
                rand: String(Math.random()).slice(2), pv_id: pageView, url: site?.address + path, ...what,
            });
            // no-referrer: an older link has the query in its query string, which a referrer would hold.
            win.fetch(config.matomo + 'matomo.php?' + parameters, {
                mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
            }).catch(() => {}); // offline, or blocked
        }

        const from = otherOrigin(win);
        send({action_name: title, ...(from && {urlref: from})});
        for (const type of new Set(actions.map((action) => action.type))) {
            // After the page's own listeners. A click that waits for the unfinished-edit dialog doesn't get here; its
            // replay does.
            win.document.addEventListener(type, (event) => {
                // The target can be the document, which has no closest.
                const target = /** @type {Partial<Element> | null} */ (event.target);
                const action = actions.find((one) => one.type === type && target?.closest?.(one.selector));
                if (action) {
                    send({ca: '1', e_c: page, e_a: action.name});
                }
            });
        }
    }

    return {setUp, isMeasured, isOptedOut, setOptedOut, browserRefuses};
})();
