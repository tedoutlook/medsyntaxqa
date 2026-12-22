// Rule: is the query written in the syntax of the chosen database? The checks themselves are in ../../databases.js
// (MedsyntaxDatabases.findings). No DOM; the interface of a rule is described in index.js.

import {MedsyntaxDatabases} from '../../databases.js';

/** @import {Query, Rule} from './index.js' */

/** @type {Rule} */
export const MedsyntaxDatabaseSyntaxRule = {
    id: 'database-syntax',
    kind: 'database',
    /**
     * [{key, text, at: {pre, ch, post}, count}], one per key; none without a database
     * @param {Query} query
     */
    check({text, database, references = []}) {
        return MedsyntaxDatabases.findings(text, database, references);
    },
};
