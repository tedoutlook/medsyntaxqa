// Rules: round and square brackets that don't balance, or are in the wrong order. No DOM; the interface of a rule is
// described in index.js. Brackets inside quotes are text, not brackets.

import {MedsyntaxTokenizer} from '../tokenizer.js';

/** @import {Query, Rule} from './index.js' */

export const MedsyntaxBracketRules = (() => {
    /**
     * The text with its quoted parts blanked out.
     * @param {string} text
     * @returns {string}
     */
    function withoutQuotedText(text) {
        return text.replace(MedsyntaxTokenizer.quotedTermRe, (quoted) => ' '.repeat(quoted.length));
    }

    // Brackets in the wrong order: a closing bracket without an open one before it, or one that closes the other
    // kind (([)]). {round, square}: which kind is wrong; interleaving makes both wrong.
    /**
     * Brackets in the wrong order (see above).
     * @param {string} text
     * @returns {{round: boolean, square: boolean}}
     */
    function orderProblems(text) {
        /** @type {string[]} */
        const open = [];
        const problems = {round: false, square: false};
        for (const character of text) {
            if (character === '(' || character === '[') {
                open.push(character);
            } else if (character === ')' || character === ']') {
                const kind = character === ')' ? 'round' : 'square';
                const last = open.pop();
                if (last === undefined) {
                    problems[kind] = true;
                } else if (last !== (kind === 'round' ? '(' : '[')) {
                    problems.round = true;
                    problems.square = true;
                }
            }
        }
        return problems;
    }

    // Too many opening brackets: {key: '<prefix>-open'}; too many closing ones: {key: '<prefix>-close'}. Wrong
    // order where the numbers do match: both, with order: true. Not when they don't: the missing bracket says enough.
    /**
     * @param {string} id
     * @param {'round' | 'square'} kind
     * @param {string} opening
     * @param {string} closing
     * @param {string} prefix
     * @returns {Rule}
     */
    function bracketRule(id, kind, opening, closing, prefix) {
        return {
            id,
            kind: 'syntax',
            breaksStructure: true,
            /** @param {Query} query */
            check({text}) {
                const brackets = withoutQuotedText(text);
                const opened = brackets.split(opening).length - 1;
                const closed = brackets.split(closing).length - 1;
                if (opened > closed) {
                    return [{key: prefix + '-open'}];
                }
                if (opened < closed) {
                    return [{key: prefix + '-close'}];
                }
                return orderProblems(brackets)[kind]
                    ? [{key: prefix + '-close', order: true}, {key: prefix + '-open', order: true}] : [];
            },
        };
    }

    return {
        round: bracketRule('round-brackets', 'round', '(', ')', 'bracket'),
        square: bracketRule('square-brackets', 'square', '[', ']', 'square-bracket'),
        withoutQuotedText,
        orderProblems,
    };
})();
