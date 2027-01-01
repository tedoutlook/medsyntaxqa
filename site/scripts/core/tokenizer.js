// Query text → tokens. No DOM.
//
// The passes below run in the same order, with the same patterns, as the regex parser they replace, so a query is
// split exactly as before. Each pass only looks at the text that earlier passes left (never inside a token),
// except quoted text: inside quotes, field codes after , or . and square brackets are still found.
//
// Tokens: {type, text}, where type is one of
//   'quote'            a quoted part, "heart attack" or 'aged'; it has children: tokens of its text, quotes included
//   'field'            a field code or subheading, attached to a word: /exp, :ti, ,ab, .mp
//   'proximity'        a proximity operator with the space before it: ' NEAR/3', ' adj/5'
//   'double-operator'  the same operator twice: ' AND AND ', ' or OR ' (operator: 'AND' or 'OR')
//   'operator'         ' AND ', ' OR ', ' NOT ' in any case, with its spaces (operator: 'AND', 'OR' or 'NOT')
//                      with the operators of a database also ' AND NOT ' (operator: 'AND NOT')
//   'bracket'          ( ) [ ], one character; inside quotes only [ and ]
//   'text'             anything else
// Joined, the texts of the tokens are the query.
//
// Some operators exist only in some databases, and are plain words elsewhere: adj3, N3, NEAR without a number, AND NOT,
// /freq=3. They are found only when tokenize gets them (MedsyntaxDatabases.operators); without, nothing changes.
// So are Ichushi-Web's symbols (' * ' is AND) and its AND that is only a space: an 'operator' with implicit: true,
// whose text is that space.

/**
 * A token of a query (the list above).
 * @typedef {object} Token
 * @property {TokenType} type
 * @property {string} text
 * @property {OperatorName} [operator] For 'operator' and 'double-operator'.
 * @property {boolean} [implicit] For 'operator': an AND that is only a space.
 * @property {Token[]} [children] For 'quote'.
 */
/** @typedef {'AND' | 'OR' | 'NOT' | 'AND NOT'} OperatorName */
/**
 * The operators of one database that the tokenizer doesn't know by itself, as global patterns.
 * @typedef {object} Operators
 * @property {RegExp} [proximity] With the space before it: ' adj3'.
 * @property {RegExp} [frequency] '/freq=3', a 'field'.
 * @property {RegExp} [andNot] With its spaces: ' AND NOT '.
 * @property {Array<{operator: OperatorName, re: RegExp}>} [symbols] With their spaces: ' * ' for AND.
 * @property {boolean} [implicitAnd] Whether a space between two search terms means AND.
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

    /** @type {(type: TokenType, name: OperatorName) => (text: string) => Token} */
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

    const operatorWordRe = /^(?:AND|OR|NOT|[*+-])$/i;
    /**
     * Whether a word of a text can be searched for: no operator, and no loose / or = (a tag with a space in it).
     * @param {string} word
     * @param {'before' | 'after'} side Where the word is, seen from the space.
     */
    const isSearchWord = (word, side) => !operatorWordRe.test(word)
        && !(side === 'before' ? /[/=]$/ : /^[/=]/).test(word);

    /**
     * Whether what is next to a space at the start or end of a text is a search term, or the end of one.
     * @param {Token | undefined} token
     * @param {'before' | 'after'} side Where the token is, seen from the space.
     */
    function isOperand(token, side) {
        if (token?.type === 'bracket') {
            return (side === 'before' ? ')]' : '([').includes(token.text);
        }
        return token?.type === 'quote' || (token?.type === 'field' && side === 'before');
    }

    /**
     * A text as texts and implicit ANDs: the spaces between two search terms.
     * @param {string} text
     * @param {Token | undefined} previous The token before the text.
     * @param {Token | undefined} next The token after it.
     * @returns {Token[]}
     */
    function splitSpaces(text, previous, next) {
        // words and the spaces between them, in turns: '' at the start or end if the text starts or ends with a space
        const pieces = text.split(/( +)/);
        /** @param {number} i */
        const isAnd = (i) => i % 2 === 1
            && (pieces[i - 1] ? isSearchWord(pieces[i - 1], 'before') : isOperand(previous, 'before'))
            && (pieces[i + 1] ? isSearchWord(pieces[i + 1], 'after') : isOperand(next, 'after'));
        /** @type {Token[]} */
        const result = [];
        let words = '';
        const endWords = () => {
            if (words) {
                result.push({type: 'text', text: words});
            }
            words = '';
        };
        pieces.forEach((piece, i) => {
            if (isAnd(i)) {
                endWords();
                result.push({type: 'operator', operator: 'AND', implicit: true, text: piece});
            } else {
                words += piece;
            }
        });
        endWords();
        return result;
    }

    /**
     * Makes an implicit AND of every space between two search terms.
     * @param {Token[]} tokens
     * @returns {Token[]}
     */
    const splitImplicitAnd = (tokens) => tokens.flatMap((token, i) =>
        (token.type === 'text' ? splitSpaces(token.text, tokens[i - 1], tokens[i + 1]) : [token]));

    /**
     * The tokens of a query.
     * @param {string} query
     * @param {Operators | null} [operators] Of the chosen database.
     * @returns {Token[]}
     */
    function tokenize(query, operators) {
        const {proximity, frequency, andNot, symbols = [], implicitAnd} = operators ?? {};
        /** @type {Token[]} */
        let tokens = [{type: 'text', text: query}];
        tokens = splitText(tokens, quotedTermRe, quoteToken);
        if (frequency) {
            tokens = splitText(tokens, frequency, ofType('field')); // before the field codes: /freq is one
        }
        tokens = splitText(tokens, fieldRe, ofType('field'));
        tokens = splitText(tokens, proximityRe, ofType('proximity'));
        if (proximity) {
            tokens = splitText(tokens, proximity, ofType('proximity'));
        }
        tokens = splitText(tokens, doubleAndRe, operator('double-operator', 'AND'));
        tokens = splitText(tokens, doubleOrRe, operator('double-operator', 'OR'));
        if (andNot) {
            tokens = splitText(tokens, andNot, operator('operator', 'AND NOT'));
        }
        tokens = splitText(tokens, andRe, operator('operator', 'AND'));
        tokens = splitText(tokens, orRe, operator('operator', 'OR'));
        tokens = splitText(tokens, notRe, operator('operator', 'NOT'));
        for (const {operator: name, re} of symbols) {
            tokens = splitText(tokens, re, operator('operator', name));
        }
        tokens = splitText(tokens, bracketRe, ofType('bracket'));
        return implicitAnd ? splitImplicitAnd(tokens) : tokens;
    }

    return {tokenize, quotedTermRe};
})();
