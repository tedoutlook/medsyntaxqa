// Rule: the same operator twice in a row (AND AND, OR OR), as the parser finds it. No DOM; the interface of a rule
// is described in index.js.

import {MedsyntaxParser} from '../parser.js';

/**
 * @import {Container} from '../parser.js'
 * @import {Query, Rule} from './index.js'
 */

/** @type {Rule} */
export const MedsyntaxDoubleOperatorRule = {
    id: 'double-operator',
    kind: 'syntax',
    /**
     * {key: 'double-and'} and/or {key: 'double-or'}, with the parts of the tree: nodes
     * @param {Query} query
     */
    check(query) {
        const tree = /** @type {Container} */ (query.tree);
        return ['AND', 'OR'].map((operator) => ({
            key: 'double-' + operator.toLowerCase(),
            nodes: MedsyntaxParser.findNodes(tree,
                (node) => node.type === 'double-operator' && node.operator === operator),
        })).filter((finding) => finding.nodes.length > 0);
    },
};
