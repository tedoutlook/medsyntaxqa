// Rule: AND and OR side by side at the same level (a AND b OR c), so the order in which they apply is unclear.
// Scopus's AND NOT counts as an AND. No DOM; the interface of a rule is described in index.js. Only when the
// brackets and quotes are right (needsStructure): otherwise the levels can't be trusted.

import {MedsyntaxParser} from '../parser.js';

/**
 * @import {Container, Node} from '../parser.js'
 * @import {Query, Rule} from './index.js'
 */

/** @type {Rule} */
export const MedsyntaxAmbiguousOperatorsRule = {
    id: 'ambiguous-operators',
    kind: 'syntax',
    needsStructure: true,
    /**
     * One finding, {key: 'ambiguous-and', and, or}: the AND and OR operators of every level that has both
     * @param {Query} query
     */
    check(query) {
        const tree = /** @type {Container} */ (query.tree);
        /** @type {Node[]} */
        const and = [];
        /** @type {Node[]} */
        const or = [];
        /** @type {(container: Container, names: string[]) => Node[]} */
        const operatorsOf = (container, names) => container.children.filter(
            (child) => child.type === 'operator' && names.includes(/** @type {string} */ (child.operator)));
        MedsyntaxParser.findNodes(tree, (node) => Boolean(node.children)).forEach((node) => {
            const container = /** @type {Container} */ (node);
            const ands = operatorsOf(container, ['AND', 'AND NOT']);
            const ors = operatorsOf(container, ['OR']);
            if (ands.length && ors.length) {
                and.push(...ands);
                or.push(...ors);
            }
        });
        return and.length ? [{key: 'ambiguous-and', and, or}] : [];
    },
};
