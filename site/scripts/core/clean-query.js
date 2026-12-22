// Clean-up of the text of a query, before it is parsed and checked. No DOM, and no messages: the EDITOR tells the user
// about replaced quotes.

export const MedsyntaxCleanQuery = (() => {
    // clean(text, {collapseSpaces}) → {text, replacedDoubleQuotes, replacedSingleQuotes}
    //   collapseSpaces  also turn several spaces into one: for a finished action, not while typing
    //   replaced…       whether curly or look-alike quotes were replaced with regular ones
    /**
     * The text of a query, cleaned up (see above).
     * @param {string} text
     * @param {{collapseSpaces?: boolean}} [options]
     * @returns {{text: string, replacedDoubleQuotes: boolean, replacedSingleQuotes: boolean}}
     */
    function clean(text, {collapseSpaces = false} = {}) {
        let str = text.replace(/[\u000A\u000D\u2028\u2029]/g, ' ');
        // Tabs and non-breaking spaces (also narrow and figure spaces) become regular spaces, so operators between
        // them are recognised.
        str = str.replace(/[\t\u00A0\u2007\u202F]/g, ' ');
        if (collapseSpaces) {
            str = str.replace(/  +/g, ' ');
        }

        const withDoubleQuotes = str.replace(/[“”″‶]/g, '"');
        const replacedDoubleQuotes = withDoubleQuotes !== str;
        str = withDoubleQuotes.replace(/[‘’′‵]/g, '\'');
        const replacedSingleQuotes = str !== withDoubleQuotes;

        // A space between an operator and a bracket; the operator becomes upper case
        str = str.replace(/AND\(/gi, 'AND (');
        str = str.replace(/\)AND/gi, ') AND');
        str = str.replace(/\)OR/gi, ') OR');
        str = str.replace(/OR\(/gi, 'OR (');
        str = str.replace(/\)NOT/gi, ') NOT');
        str = str.replace(/NOT\(/gi, 'NOT (');

        return {text: str, replacedDoubleQuotes, replacedSingleQuotes};
    }

    return {clean};
})();
