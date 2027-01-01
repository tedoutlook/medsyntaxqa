// Clean-up of the text of a query, before it is parsed and checked. No DOM, and no messages: the EDITOR tells the user
// about replaced quotes.

import {MedsyntaxTokenizer} from './tokenizer.js';

/**
 * What clean needs to write full-width syntax half-width: the database's field tags and limits, in capitals.
 * @typedef {{tags: Set<string>, limits: Set<string>}} HalfWidthCodes
 */

export const MedsyntaxCleanQuery = (() => {
    // clean(text, {collapseSpaces, halfWidth}) → {text, replacedDoubleQuotes, replacedSingleQuotes}
    //   collapseSpaces  also turn several spaces into one: for a finished action, not while typing
    //   halfWidth       also write full-width syntax half-width (Ichushi-Web): brackets, double quotes, spaces, operators,
    //                   field tags, limits and references; not the search terms, nor text in quotes. Also only for a
    //                   finished action: a change of the box breaks off an input method. Null: not.
    //   replaced…       whether curly or look-alike quotes were replaced with regular ones
    /**
     * Full-width letters, digits and signs as half-width ones.
     * @param {string} text
     */
    const narrow = (text) => text.replace(/[\uFF01-\uFF5E]/g,
        (character) => String.fromCharCode(character.charCodeAt(0) - 0xFEE0));

    /**
     * Full-width syntax as half-width, in a text without quoted parts.
     * @param {string} text
     * @param {HalfWidthCodes} codes
     * @returns {string}
     */
    function narrowSyntax(text, {tags, limits}) {
        /** @type {(codes: Set<string>) => (match: string, code: string) => string} */
        const ifKnown = (codes) => (match, code) =>
            (narrow(code).toUpperCase().split(',').every((one) => codes.has(one)) ? narrow(match) : match);
        return text.replace(/\u3000/g, ' ')
            .replace(/[（）]/g, narrow)
            .replace(/(?<![^\s()])[AＡaａ][NＮnｎ][DＤdｄ](?![^\s()])/g, narrow)
            .replace(/(?<![^\s()])[OＯoｏ][RＲrｒ](?![^\s()])/g, narrow)
            .replace(/(?<![^\s()])[NＮnｎ][OＯoｏ][TＴtｔ](?![^\s()])/g, narrow)
            .replace(/(?<= )[＊＋－](?= )/g, narrow)
            .replace(/(?<![^\s()])[#＃][0-9０-９]+(?![^\s()])/g, narrow)
            // one tag or more: ／ＴＩ，ＡＢ
            .replace(/[/／]([A-Za-zＡ-Ｚａ-ｚ]{2,3}(?:[,，][A-Za-zＡ-Ｚａ-ｚ]{2,3})*)(?![\p{L}\p{N}])/gu, ifKnown(tags))
            // Spaces around the sign are a mistake, which the checks find once it is half-width. Then only capitals are a tag.
            .replace(/[/／] +([A-ZＡ-Ｚ]{2,3})(?![\p{L}\p{N}])/gu, ifKnown(tags))
            .replace(/(?<![^\s()])([A-Za-zＡ-Ｚａ-ｚ]{2,4}) *[=＝]/g, ifKnown(limits));
    }

    /**
     * Full-width syntax as half-width, except in quotes: the quoted parts are those the visualisation shows.
     * @param {string} text
     * @param {HalfWidthCodes} codes
     * @returns {string}
     */
    function narrowOutsideQuotes(text, codes) {
        let result = '';
        let done = 0;
        for (const {index, 0: quoted} of text.matchAll(MedsyntaxTokenizer.quotedTermRe)) {
            result += narrowSyntax(text.slice(done, index), codes) + quoted;
            done = index + quoted.length;
        }
        return result + narrowSyntax(text.slice(done), codes);
    }

    /**
     * The text of a query, cleaned up (see above).
     * @param {string} text
     * @param {{collapseSpaces?: boolean, halfWidth?: HalfWidthCodes | null}} [options]
     * @returns {{text: string, replacedDoubleQuotes: boolean, replacedSingleQuotes: boolean}}
     */
    function clean(text, {collapseSpaces = false, halfWidth = null} = {}) {
        let str = text.replace(/[\u000A\u000D\u2028\u2029]/g, ' ');
        // Tabs and non-breaking spaces (also narrow and figure spaces) become regular spaces, so operators between
        // them are recognised.
        str = str.replace(/[\t\u00A0\u2007\u202F]/g, ' ');
        if (halfWidth) {
            str = str.replace(/＂/g, '"');
        }

        const withDoubleQuotes = str.replace(/[“”″‶]/g, '"');
        const replacedDoubleQuotes = withDoubleQuotes !== str;
        str = withDoubleQuotes.replace(/[‘’′‵]/g, '\'');
        const replacedSingleQuotes = str !== withDoubleQuotes;

        if (halfWidth) {
            str = narrowOutsideQuotes(str, halfWidth);
        }
        if (collapseSpaces) {
            str = str.replace(/  +/g, ' ');
        }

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
