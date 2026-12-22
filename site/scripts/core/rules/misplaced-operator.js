// Rule: an AND, OR or NOT without a search term before or after it (AND heart, heart AND, heart AND OR lung). No DOM;
// the interface of a rule is described in index.js. Only when the brackets and quotes are right (needsStructure):
// otherwise the levels can't be trusted.

import {MedsyntaxParser} from '../parser.js';

/**
 * @import {Container, Node} from '../parser.js'
 * @import {Query, Rule} from './index.js'
 */

/** @type {Rule} */
export const MedsyntaxMisplacedOperatorRule = (() => {
    const operatorRe = /^(AND|OR|NOT)$/i;
    const operand = 'operand';

    // The words of a text as a row (see rowOf). The parser leaves an operator in a text if it has no space of its own
    // on both sides: at the start or end of the text, never in the middle.
    /**
     * @param {string} text
     * @param {Node | undefined} next The part after it.
     * @returns {string[]}
     */
    function rowOfText(text, next) {
        const words = text.split(/\s+/).filter(Boolean);
        /** @type {string[]} */
        const after = [];
        // OR[tiab] searches for the word OR
        if (words.length && next && ['field', 'square-group'].includes(next.type) && /\S$/.test(text)) {
            words.pop();
            after.push(operand);
        }
        /** @type {string[]} */
        const before = [];
        while (words.length && operatorRe.test(words[0])) {
            before.push(/** @type {string} */ (words.shift()).toUpperCase());
        }
        while (words.length && operatorRe.test(words[words.length - 1])) {
            after.unshift(/** @type {string} */ (words.pop()).toUpperCase());
        }
        return [...before, ...(words.length ? [operand] : []), ...after];
    }

    /**
     * The parts of one level, in order: 'AND', 'OR', 'NOT' or operand. AND AND is one AND: double-operator.js warns.
     * @param {Container} container
     * @returns {string[]}
     */
    function rowOf(container) {
        return container.children.flatMap((child, i) => {
            if (child.type === 'operator' || child.type === 'double-operator') {
                return [/** @type {string} */ (child.operator)];
            }
            if (child.type === 'term' || child.type === 'text') {
                return rowOfText(child.text, container.children[i + 1]);
            }
            return [operand];
        });
    }

    // The positions in a row of the operators that miss a search term. AND NOT is right in Scopus; for the other
    // databases it is a database check (databases.js).
    /**
     * @param {string[]} row
     * @returns {number[]}
     */
    function misplacedIn(row) {
        return [...row.keys()].filter((i) => row[i] !== operand && (i === 0 || i === row.length - 1
            || (row[i - 1] !== operand && !(row[i - 1] === 'AND' && row[i] === 'NOT'))));
    }

    return {
        id: 'misplaced-operator',
        kind: 'syntax',
        needsStructure: true,
        // One finding, {key: 'misplaced-operator', atEnd}. atEnd: the only one is the last word of the query, so the
        // user may still be typing.
        /** @param {Query} query */
        check(query) {
            const tree = /** @type {Container} */ (query.tree);
            const misplaced = MedsyntaxParser.findNodes(tree, (node) => node.type === 'query' || node.type === 'group')
                .flatMap((container) => {
                    const row = rowOf(/** @type {Container} */ (container));
                    return misplacedIn(row).map((i) => container === tree && i === row.length - 1);
                });
            return misplaced.length ? [{key: 'misplaced-operator', atEnd: misplaced.every(Boolean)}] : [];
        },
    };
})();
