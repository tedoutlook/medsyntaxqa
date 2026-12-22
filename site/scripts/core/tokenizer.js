// Query text → tokens. No DOM.
//
// The passes below run in the same order, with the same patterns, as the regex parser they replace, so a query is
// split exactly as before. Each pass only looks at the text that earlier passes left (never inside a token),
// except quoted text: inside quotes, field codes after , or . and square brackets are still found.
//
// Tokens: {type, text}, where type is one of
//   'quote'            a quoted part, "heart attack" or 'aged'; it has children: tokens of its text, quotes included
//   'field'            a field code or subheading, attached to a word: /exp, :ti, ,ab, .mp
//   'proximity'        a proximity operator with the word before it: ' NEAR/3', ' adj/5'
//   'double-operator'  the same operator twice: ' AND AND ', ' or OR ' (operator: 'AND' or 'OR')
//   'operator'         ' AND ', ' OR ', ' NOT ' in any case, with its spaces (operator: 'AND', 'OR' or 'NOT')
//   'bracket'          ( ) [ ], one character; inside quotes only [ and ]
//   'text'             anything else
// Joined, the texts of the tokens are the query.

/**
 * A token of a query (the list above).
 * @typedef {object} Token
 * @property {TokenType} type
 * @property {string} text
 * @property {'AND' | 'OR' | 'NOT'} [operator] For 'operator' and 'double-operator'.
 * @property {Token[]} [children] For 'quote'.
 */
/** @typedef {'quote' | 'field' | 'proximity' | 'double-operator' | 'operator' | 'bracket' | 'text'} TokenType */

export const MedsyntaxTokenizer = (() => {
    // a quoted part: from a quote to the next of the same kind, where a backslash escapes a character
    const quotedTermRe = /(["'])(?:(?=(\\?))\2.)*?\1/g;
    // a field code: one of / : , . then a letter and at least one more word character
    const fieldRe = /(([\/][A-Za-z])\w+|([\:][A-Za-z])\w+|([,][A-Za-z])\w+|([.][A-Za-z])\w+)/gi;
    // inside quotes a space counts as a word character for field codes: "a,bc d" is "a and the field ,bc d"
    const fieldInQuotesRe = /(([,][A-Za-z])[\w ]+|([.][A-Za-z])[\w ]+)/gi;
    const proximityRe = /(( \w+[A-Za-z][\/][0-9]+)|( [A-Za-z][\/][0-9]+))/gi;
    const doubleAndRe = /( AND AND | AND and | and AND | and and )/gi;
    const doubleOrRe = /( OR OR | OR or | or OR | or or )/gi;
    const andRe = /( AND | and )/gi;
    const orRe = /( OR | or )/gi;
    const notRe = /( NOT | not )/gi;
    const bracketRe = /[()\[\]]/g;
    const squareBracketRe = /[\[\]]/g;

    /**
     * Split every text token in tokens on the matches of re; make makeToken(match) of each match.
     * @param {Token[]} tokens
     * @param {RegExp} re
     * @param {(text: string) => Token} makeToken
     * @returns {Token[]}
     */
    function splitText(tokens, re, makeToken) {
        /** @type {Token[]} */
        const result = [];
        for (const token of tokens) {
            if (token.type !== 'text') {
                result.push(token);
                continue;
            }
            let done = 0;
            for (const match of token.text.matchAll(re)) {
                if (match.index > done) {
                    result.push({type: 'text', text: token.text.slice(done, match.index)});
                }
                result.push(makeToken(match[0]));
                done = match.index + match[0].length;
            }
            if (done < token.text.length) {
                result.push({type: 'text', text: token.text.slice(done)});
            }
        }
        return result;
    }

    /** @type {(type: TokenType, name: 'AND' | 'OR' | 'NOT') => (text: string) => Token} */
    const operator = (type, name) => (text) => ({type, operator: name, text});
    /** @type {(type: TokenType) => (text: string) => Token} */
    const ofType = (type) => (text) => ({type, text});

    /**
     * @param {string} text
     * @returns {Token}
     */
    function quoteToken(text) {
        /** @type {Token[]} */
        let children = [{type: 'text', text}];
        children = splitText(children, fieldInQuotesRe, ofType('field'));
        children = splitText(children, squareBracketRe, ofType('bracket'));
        return {type: 'quote', text, children};
    }

    /**
     * The tokens of a query.
     * @param {string} query
     * @returns {Token[]}
     */
    function tokenize(query) {
        /** @type {Token[]} */
        let tokens = [{type: 'text', text: query}];
        tokens = splitText(tokens, quotedTermRe, quoteToken);
        tokens = splitText(tokens, fieldRe, ofType('field'));
        tokens = splitText(tokens, proximityRe, ofType('proximity'));
        tokens = splitText(tokens, doubleAndRe, operator('double-operator', 'AND'));
        tokens = splitText(tokens, doubleOrRe, operator('double-operator', 'OR'));
        tokens = splitText(tokens, andRe, operator('operator', 'AND'));
        tokens = splitText(tokens, orRe, operator('operator', 'OR'));
        tokens = splitText(tokens, notRe, operator('operator', 'NOT'));
        tokens = splitText(tokens, bracketRe, ofType('bracket'));
        return tokens;
    }

    return {tokenize, quotedTermRe};
})();
