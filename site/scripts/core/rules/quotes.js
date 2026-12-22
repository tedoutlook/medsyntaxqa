// Rule: an odd number of double or single quotes. No DOM; the interface of a rule is described in index.js.

/** @import {Query, Rule} from './index.js' */

/** @type {Rule} */
export const MedsyntaxQuotesRule = {
    id: 'quotes',
    kind: 'syntax',
    breaksStructure: true,
    /**
     * One finding per kind of quote with an odd count: {key: 'quotes', quote}
     * @param {Query} query
     */
    check({text}) {
        return ['"', '\''].filter((quote) => (text.split(quote).length - 1) % 2 !== 0)
            .map((quote) => ({key: 'quotes', quote}));
    },
};
