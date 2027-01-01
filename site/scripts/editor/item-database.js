// The database checks in an item: an EDITOR embedded in the WORKSPACE (?ws=<id>). The WORKSPACE chooses one database
// for all its items and sends its id in itemState; the checks are in ../databases.js. Does nothing in an EDITOR that is
// opened directly. The checks run through the rule list (core/rules/, kind 'database'). The database also decides which
// words the visualisation shows as operators (itemOperators): adj3 in Ovid, N3 in EBSCO; and whether the clean-up writes
// full-width syntax half-width (itemHalfWidth): Ichushi-Web.

import {MedsyntaxRules} from '../core/rules/index.js';
import {MedsyntaxDatabases} from '../databases.js';
import {MedsyntaxProtocol} from '../infra/protocol.js';
import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';
import {findReferences} from '../references.js';
import {MedsyntaxWarningsView} from '../ui/warnings-view.js';
import {editorHost, renderAgain} from './editor.js';

/**
 * @import {DatabaseFinding} from '../databases.js'
 * @import {Finding} from '../core/rules/index.js'
 * @import {HalfWidthCodes} from '../core/clean-query.js'
 * @import {Operators} from '../core/tokenizer.js'
 */

// The id of the WORKSPACE's database, or null: no database, no checks (also before itemState arrives).
/** @type {string | null} */
export let itemDatabase = null;

/**
 * The operators that only the item's database has; none without a database.
 * @returns {Operators | null}
 */
export const itemOperators = () => MedsyntaxDatabases.operators(itemDatabase);

/**
 * What the clean-up needs to write the full-width syntax of the item's database half-width; null: it doesn't.
 * @returns {HalfWidthCodes | null}
 */
export const itemHalfWidth = () => MedsyntaxDatabases.halfWidth(itemDatabase);

// What else follows a change of database: the references (main.js passes drawReferences of item-references.js, which
// imports this module, so it can't be imported here). Set in setUpItemDatabase.
/** @type {() => void} */
let afterDatabaseChange = () => {};

// One warning per kind of finding, after the EDITOR's own warnings.
const databaseWarnings = document.createElement('div');

// "message …text before [spot] text after…" with the spot marked, and the number of them if there are more.
/**
 * @param {Finding} finding A finding of the database rule.
 * @returns {HTMLParagraphElement}
 */
function databaseWarning(finding) {
    const {key, text, at, count} = /** @type {Finding & DatabaseFinding} */ (finding);
    const warning = document.createElement('p');
    warning.className = 'warning-medsyntax warning-database';
    warning.dataset.finding = key;
    warning.append(text);
    if (at.ch.trim() !== '') {
        const context = document.createElement('span');
        context.className = 'finding-context';
        const mark = document.createElement('mark');
        mark.textContent = at.ch;
        context.append(at.pre, mark, at.post);
        warning.append(' ', context);
    }
    if (count > 1) {
        warning.append(` (${count} times)`);
    }
    return warning;
}

/** Shows the database warnings of the query. */
export function drawDatabaseFindings() {
    const query = /** @type {HTMLTextAreaElement} */ (document.getElementById('query-input1')).value;
    const references = findReferences(query, MedsyntaxDatabases.referencePrefix(itemDatabase));
    const found = MedsyntaxRules.check({text: query, database: itemDatabase, references}, 'database');
    databaseWarnings.replaceChildren(...found.map(databaseWarning));
    databaseWarnings.hidden = found.length === 0;
}

// A database (id or null) from the WORKSPACE: in itemState, or at once when it renumbers this item's references
// (renumberItemReferences). Which words are references can change with it (Ovid: 1, EBSCO: S1).
// A change of database in the WORKSPACE is timed until here, also when it was this one already (timing-marks.js).
/**
 * The item's database changed (or not).
 * @param {string | null} database A databases.js id, or null.
 */
export function setItemDatabase(database) {
    if (database !== itemDatabase) {
        const operatorsBefore = itemOperators();
        itemDatabase = database;
        if (itemOperators() !== operatorsBefore) {
            renderAgain();
        }
        databaseWarnings.dataset.database = database || '';
        drawDatabaseFindings();
        afterDatabaseChange();
    }
    MedsyntaxTimingMarks.end(window, 'databaseWarnings');
}

// Only in an item (hosts/workspace-host.js). afterDatabaseChange: what else follows a change of database.
/**
 * Only in an item: the database warnings.
 * @param {{afterDatabaseChange: () => void}} options
 */
export const setUpItemDatabase = ({afterDatabaseChange: followUp}) => editorHost.setUpItem(() => {
    afterDatabaseChange = followUp;
    databaseWarnings.id = 'warnings-database';
    databaseWarnings.dataset.database = ''; // the database it checks against
    databaseWarnings.hidden = true;
    MedsyntaxWarningsView.element('ambiguous-and').after(databaseWarnings);
    // From the WORKSPACE (protocol.js). A missing database is no database.
    MedsyntaxProtocol.onWorkspaceMessage(window, 'itemState', (state) => setItemDatabase(state.database || null));
});
