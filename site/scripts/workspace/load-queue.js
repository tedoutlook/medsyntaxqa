// Which items of the WORKSPACE load now, and which wait for their turn. Each item loads a whole EDITOR (about 45 files),
// and with a hundred at once Chromium refuses requests (ERR_INSUFFICIENT_RESOURCES), so items would stay without
// their scripts. No DOM: an item is any object, and the caller loads it.
//
//   createLoadQueue({atOnce, load, wait})   a queue in which at most atOnce items load at the same time
//     add(item)    load it (load(item)), or let it wait for its turn (wait(item)); an item that is loading loads again
//                  at once, and one that waits keeps its place (wait(item) runs again)
//     now(item)    it waits: load it at once, also above atOnce (the user goes to it, or just moved or added it)
//     leave(item)  it has loaded, failed or left the list: the next one gets its turn, once the running code is done
//                  (so taking many items out of the list starts none of them)

/**
 * What the queue asks of its caller.
 * @template T
 * @typedef {object} Loader
 * @property {number} atOnce
 * @property {(item: T) => void} load
 * @property {(item: T) => void} wait
 */

export const MedsyntaxLoadQueue = (() => {
    /**
     * A queue in which at most loader.atOnce items load at the same time.
     * @template T
     * @param {Loader<T>} loader
     */
    function createLoadQueue(loader) {
        /** @type {T[]} In the order in which they get their turn. */
        let waiting = [];
        /** @type {Set<T>} */
        const loading = new Set();

        /** @param {T} item */
        function start(item) {
            waiting = waiting.filter((other) => other !== item);
            loading.add(item);
            loader.load(item);
        }

        function startNext() {
            while (waiting.length > 0 && loading.size < loader.atOnce) {
                start(waiting[0]);
            }
        }

        /** @param {T} item */
        function add(item) {
            // Not before the ones that wait, also when there is room (startNext is on its way then).
            if (loading.has(item) || (loading.size < loader.atOnce && waiting.length === 0)) {
                start(item);
            } else {
                if (!waiting.includes(item)) {
                    waiting.push(item);
                }
                loader.wait(item);
            }
        }

        /** @param {T} item */
        function now(item) {
            if (waiting.includes(item)) {
                start(item);
            }
        }

        /** @param {T} item */
        function leave(item) {
            loading.delete(item);
            waiting = waiting.filter((other) => other !== item);
            queueMicrotask(startNext);
        }

        return {add, now, leave};
    }

    return {createLoadQueue};
})();
