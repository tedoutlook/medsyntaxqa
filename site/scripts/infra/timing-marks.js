// How long the moments that the user waits for take, measured by the pages themselves, for the timing tests in
// Playwright (playwright/timing.spec.ts), which check them against budgets. The Bombadil spec of the WORKSPACE reads
// whether an item is loading from it. Used by both pages. No DOM; gets its windows passed in, and uses only their
// performance timeline (user timing marks), so it shows nothing and costs next to nothing.
//
//   start(win, name, key, {restart})  the wait for name begins, as a mark in win's timeline. A wait that has begun
//                                     keeps its start, unless restart (the last of several, such as typing)
//   end(win, name, key)               it is over: its duration is recorded in win, and its start mark cleared.
//                                     Returns the duration in ms, or null when it hadn't begun
//   cancel(win, name, key)            it ends without counting (a failed load, a link that needed no writing)
//   record(win, name, key, ms)        a duration measured in one go
//   durations(win)                    the last durations recorded in win: [{name, key, ms}], oldest first
//   isWaiting(win, name)              whether a wait for name (any key) has begun in win and not ended
//   forgetDurations(win)              clears the durations recorded in win, so only later ones count (the
//                                     timing tests, between set-up and action); waits that began keep running
//
// The names (one budget each in playwright/timing-budgets.ts):
//   itemReady        WORKSPACE: a card starts to load its item, until the item is ready (item-loading.js). Key: id
//   visualisation    EDITOR: a check starts, until the query is rendered (syntaxCheck in editor.js)
//   itemState        item: the WORKSPACE sends itemState, until the item has applied it (editor/item.js)
//   references       item: the WORKSPACE sends references, until the chips are drawn (editor/item-references.js)
//   databaseWarnings item: the database changes in the WORKSPACE, until the database warnings follow
//   link             standalone EDITOR: the last change to save, until the link is written (standalone-host.js)
// Starts and ends in an item's window have the key '' : the window is the item. The WORKSPACE puts some of those
// starts in the item's timeline itself.

/** @typedef {'itemReady' | 'visualisation' | 'itemState' | 'references' | 'databaseWarnings' | 'link'} WaitName */
/**
 * A recorded duration.
 * @typedef {{name: WaitName, key: string | number, ms: number}} Duration
 */

export const MedsyntaxTimingMarks = (() => {
    const startPrefix = 'medsyntax-start:';
    const durationPrefix = 'medsyntax-duration:';
    // Durations stay until this many newer ones are recorded, so a page that runs long can't fill its timeline.
    const kept = 200;
    /** @type {WeakMap<Window, number>} */
    const counts = new WeakMap();

    /**
     * Milliseconds since the Unix epoch, comparable between the windows of one browser
     * @param {Window} win
     */
    const nowIn = (win) => win.performance.timeOrigin + win.performance.now();
    /** @type {(name: WaitName, key: string | number) => string} */
    const startName = (name, key) => startPrefix + name + ':' + key;

    /**
     * @param {Window} win
     * @param {WaitName} name
     * @param {string | number} key
     * @returns {PerformanceMark | null}
     */
    function startMark(win, name, key) {
        return /** @type {PerformanceMark | undefined} */ (
            win.performance.getEntriesByName(startName(name, key), 'mark')[0]) || null;
    }

    /**
     * The wait for name begins (see above).
     * @param {Window} win
     * @param {WaitName} name
     * @param {string | number} [key]
     * @param {{restart?: boolean}} [options]
     */
    function start(win, name, key = '', {restart = false} = {}) {
        try {
            if (startMark(win, name, key)) {
                if (!restart) {
                    return;
                }
                win.performance.clearMarks(startName(name, key));
            }
            win.performance.mark(startName(name, key), {detail: {at: nowIn(win)}});
        } catch (error) {
            // A window that is gone or not ours: nothing to time
        }
    }

    /**
     * A duration measured in one go. Returns ms.
     * @param {Window} win
     * @param {WaitName} name
     * @param {string | number} key
     * @param {number} ms
     * @returns {number}
     */
    function record(win, name, key, ms) {
        try {
            const count = (counts.get(win) || 0) + 1;
            counts.set(win, count);
            win.performance.mark(durationPrefix + count, {detail: {name, key, ms}});
            if (count > kept) {
                win.performance.clearMarks(durationPrefix + (count - kept));
            }
        } catch (error) {
            // as above
        }
        return ms;
    }

    /**
     * The wait is over: its duration in ms, or null when it hadn't begun.
     * @param {Window} win
     * @param {WaitName} name
     * @param {string | number} [key]
     * @returns {number | null}
     */
    function end(win, name, key = '') {
        try {
            const mark = startMark(win, name, key);
            if (!mark) {
                return null;
            }
            win.performance.clearMarks(startName(name, key));
            return record(win, name, key, nowIn(win) - mark.detail.at);
        } catch (error) {
            return null;
        }
    }

    /**
     * The wait ends without counting.
     * @param {Window} win
     * @param {WaitName} name
     * @param {string | number} [key]
     */
    function cancel(win, name, key = '') {
        try {
            win.performance.clearMarks(startName(name, key));
        } catch (error) {
            // as above
        }
    }

    /**
     * The last durations recorded in win, oldest first.
     * @param {Window} win
     * @returns {Duration[]}
     */
    function durations(win) {
        return /** @type {PerformanceMark[]} */ (win.performance.getEntriesByType('mark'))
            .filter((entry) => entry.name.startsWith(durationPrefix))
            .map((entry) => entry.detail);
    }

    /**
     * Whether a wait for name (any key) has begun in win and not ended.
     * @param {Window} win
     * @param {WaitName} name
     * @returns {boolean}
     */
    function isWaiting(win, name) {
        try {
            return win.performance.getEntriesByType('mark')
                .some((entry) => entry.name.startsWith(startPrefix + name + ':'));
        } catch (error) {
            return false;
        }
    }

    /**
     * Clear the durations recorded in win.
     * @param {Window} win
     */
    function forgetDurations(win) {
        try {
            win.performance.getEntriesByType('mark')
                .filter((entry) => entry.name.startsWith(durationPrefix))
                .forEach((entry) => win.performance.clearMarks(entry.name));
        } catch (error) {
            // as above
        }
    }

    return {start, end, cancel, record, durations, isWaiting, forgetDurations, startPrefix, durationPrefix};
})();
