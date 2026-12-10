// Rule: AND and OR side by side at the same level (a AND b OR c), so the order in which they apply is unclear.
// No DOM; the interface of a rule is described in index.js. Only when the brackets and quotes are right
// (needsStructure): otherwise the levels can't be trusted.

import {MedsyntaxParser} from '../parser.js';

export const MedsyntaxAmbiguousOperatorsRule = {
    id: 'ambiguous-operators',
    kind: 'syntax',
    needsStructure: true,
    // One finding, {key: 'ambiguous-and', and, or}: the AND and OR operators of every level that has both
    check({tree}) {
        const and = [];
        const or = [];
        const operatorsOf = (container, operator) => container.children.filter(
            (child) => child.type === 'operator' && child.operator === operator);
        MedsyntaxParser.findNodes(tree, (node) => Boolean(node.children)).forEach((container) => {
            const ands = operatorsOf(container, 'AND');
            const ors = operatorsOf(container, 'OR');
            if (ands.length && ors.length) {
                and.push(...ands);
                or.push(...ors);
            }
        });
        return and.length ? [{key: 'ambiguous-and', and, or}] : [];
    },
};
