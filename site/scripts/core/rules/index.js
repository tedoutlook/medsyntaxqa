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

export const MedsyntaxRules = (() => {
    const rules = [
        MedsyntaxQuotesRule,
        MedsyntaxBracketRules.round,
        MedsyntaxBracketRules.square,
        MedsyntaxDoubleOperatorRule,
        MedsyntaxMisplacedOperatorRule,
        MedsyntaxAmbiguousOperatorsRule,
        MedsyntaxDatabaseSyntaxRule,
    ];
    const byId = (id) => rules.find((rule) => rule.id === id);

    // Whether these findings break the structure (breaksStructure)
    const structureIsBroken = (findings) => findings.some((finding) => byId(finding.rule).breaksStructure);

    function run(list, query) {
        const findings = [];
        for (const rule of list) {
            if (rule.needsStructure && structureIsBroken(findings)) {
                continue;
            }
            rule.check(query).forEach((finding) => findings.push({rule: rule.id, ...finding}));
        }
        return findings;
    }

    // The findings of the rules of one kind ('syntax' by default)
    const check = (query, kind = 'syntax') => run(rules.filter((rule) => rule.kind === kind), query);

    // Only the findings that break the structure: the checks of the text alone, before a scope edit is accepted
    const structureFindings = (text) => run(rules.filter((rule) => rule.breaksStructure), {text});

    return {rules, byId, check, structureFindings, structureIsBroken};
})();
