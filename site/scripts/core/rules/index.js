// The rule list: every check of a query, in the order its findings are shown. No DOM. A new check is a new rule
// file in this folder, imported and listed here.
//
// A rule: {id, kind, check(query) → findings, breaksStructure?, needsStructure?}
//   kind             'syntax': the EDITOR's own warnings; 'database': the checks for the WORKSPACE's database
//   check(query)     query: {text, tree, database, references}, as far as the rule needs them:
//                      text        the query, as in the query box after clean-up
//                      tree        its syntax tree (core/parser.js)
//                      database    a databases.js id, or null
//                      references  [{start, end}] of the references to other items (references.js)
//   breaksStructure  its findings mean the brackets or quotes are wrong: the levels of the tree can't be trusted,
//                    and a scope edit can't start (or be accepted)
//   needsStructure   it runs only when no rule before it broke the structure
// A finding: {rule, key, ...}. key names the warning (in the EDITOR, the element #warning-<key>); rule is the rule's
// id, added by check. The rest depends on the rule.

import {MedsyntaxAmbiguousOperatorsRule} from './ambiguous-operators.js';
import {MedsyntaxBracketRules} from './brackets.js';
import {MedsyntaxDatabaseSyntaxRule} from './database-syntax.js';
import {MedsyntaxDoubleOperatorRule} from './double-operator.js';
import {MedsyntaxMisplacedOperatorRule} from './misplaced-operator.js';
import {MedsyntaxQuotesRule} from './quotes.js';

/**
 * @import {Container, Node} from '../parser.js'
 * @import {Spot} from '../../databases.js'
 */

/**
 * What a rule checks (the list above); each rule names what it reads.
 * @typedef {object} Query
 * @property {string} text
 * @property {Container} [tree] Always there for the 'syntax' rules that read it (needsStructure, double-operator):
 *     check gets it from the EDITOR; structureFindings runs only the rules that read the text.
 * @property {string | null} [database]
 * @property {Array<{start: number, end: number}>} [references]
 */
/**
 * A check of a query (the list above).
 * @typedef {object} Rule
 * @property {string} id
 * @property {'syntax' | 'database'} kind
 * @property {boolean} [breaksStructure]
 * @property {boolean} [needsStructure]
 * @property {(query: Query) => RuleFinding[]} check
 */
/**
 * A finding: key names its warning, rule is the rule's id. The other properties depend on the rule.
 * @typedef {object} Finding
 * @property {string} rule
 * @property {string} key
 * @property {Node[]} [and] ambiguous-operators: the AND operators of the levels with both.
 * @property {Node[]} [or] ambiguous-operators: their OR operators.
 * @property {Node[]} [nodes] double-operator: the parts of the tree.
 * @property {boolean} [atEnd] misplaced-operator: the only one is the query's last word.
 * @property {boolean} [order] brackets: the numbers match, the order doesn't.
 * @property {string} [quote] quotes: which quote has an odd count.
 * @property {string} [text] database-syntax: the message.
 * @property {Spot} [at] database-syntax: where.
 * @property {number} [count] database-syntax: how many.
 */
/** @typedef {Omit<Finding, 'rule'>} RuleFinding A finding as its rule returns it, before check adds rule. */

export const MedsyntaxRules = (() => {
    /** @type {Rule[]} */
    const rules = [
        MedsyntaxQuotesRule,
        MedsyntaxBracketRules.round,
        MedsyntaxBracketRules.square,
        MedsyntaxDoubleOperatorRule,
        MedsyntaxMisplacedOperatorRule,
        MedsyntaxAmbiguousOperatorsRule,
        MedsyntaxDatabaseSyntaxRule,
    ];
    /**
     * The rule with this id.
     * @param {string} id
     * @returns {Rule | undefined}
     */
    const byId = (id) => rules.find((rule) => rule.id === id);

    /**
     * Whether these findings break the structure (breaksStructure).
     * @param {Finding[]} findings
     * @returns {boolean}
     */
    const structureIsBroken = (findings) => findings.some((finding) => /** @type {Rule} */ (byId(finding.rule)).breaksStructure);

    /**
     * @param {Rule[]} list
     * @param {Query} query
     * @returns {Finding[]}
     */
    function run(list, query) {
        /** @type {Finding[]} */
        const findings = [];
        for (const rule of list) {
            if (rule.needsStructure && structureIsBroken(findings)) {
                continue;
            }
            rule.check(query).forEach((finding) => findings.push({rule: rule.id, ...finding}));
        }
        return findings;
    }

    /**
     * The findings of the rules of one kind ('syntax' by default).
     * @param {Query} query
     * @param {'syntax' | 'database'} [kind]
     * @returns {Finding[]}
     */
    const check = (query, kind = 'syntax') => run(rules.filter((rule) => rule.kind === kind), query);

    /**
     * Only the findings that break the structure: the checks of the text alone, before a scope edit is accepted.
     * @param {string} text
     * @returns {Finding[]}
     */
    const structureFindings = (text) => run(rules.filter((rule) => rule.breaksStructure), {text});

    return {rules, byId, check, structureFindings, structureIsBroken};
})();
