// The database checks in an item: an EDITOR embedded in the WORKSPACE (?ws=<id>). The WORKSPACE chooses one database
// for all its items and sends its id in itemState; the checks are in ../databases.js. Does nothing in an EDITOR that is
// opened directly. The checks run through the rule list (core/rules/, kind 'database').

import {MedsyntaxRules} from '../core/rules/index.js';
import {MedsyntaxDatabases} from '../databases.js';
import {MedsyntaxProtocol} from '../infra/protocol.js';
import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';
import {findReferences} from '../references.js';
import {MedsyntaxWarningsView} from '../ui/warnings-view.js';
import {editorHost} from './editor.js';

// The id of the WORKSPACE's database, or null: no database, no checks (also before itemState arrives).
export let itemDatabase = null;

// What else follows a change of database: the references (main.js passes drawReferences of item-references.js, which
// imports this module, so it can't be imported here). Set in setUpItemDatabase.
let afterDatabaseChange = () => {};

// One warning per kind of finding, after the EDITOR's own warnings.
const databaseWarnings = document.createElement('div');

// "message …text before [spot] text after…" with the spot marked, and the number of them if there are more.
function databaseWarning({key, text, at, count}) {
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

function drawDatabaseFindings() {
    const query = document.getElementById('query-input1').value;
    const references = findReferences(query, MedsyntaxDatabases.referencePrefix(itemDatabase));
    const found = MedsyntaxRules.check({text: query, database: itemDatabase, references}, 'database');
    databaseWarnings.replaceChildren(...found.map(databaseWarning));
    databaseWarnings.hidden = found.length === 0;
}

// A database (id or null) from the WORKSPACE: in itemState, or at once when it renumbers this item's references
// (renumberItemReferences). Which words are references can change with it (Ovid: 1, EBSCO: S1).
// A change of database in the WORKSPACE is timed until here, also when it was this one already (timing-marks.js).
export function setItemDatabase(database) {
    if (database !== itemDatabase) {
        itemDatabase = database;
        databaseWarnings.dataset.database = database || '';
        drawDatabaseFindings();
        afterDatabaseChange();
    }
    MedsyntaxTimingMarks.end(window, 'databaseWarnings');
}

// Only in an item (hosts/workspace-host.js). afterDatabaseChange: what else follows a change of database.
export const setUpItemDatabase = ({afterDatabaseChange: followUp}) => editorHost.setUpItem(() => {
    afterDatabaseChange = followUp;
    databaseWarnings.id = 'warnings-database';
    databaseWarnings.dataset.database = ''; // the database it checks against
    databaseWarnings.hidden = true;
    MedsyntaxWarningsView.element('ambiguous-and').after(databaseWarnings);
    document.addEventListener('medsyntax:rendered', drawDatabaseFindings);
    // From the WORKSPACE (protocol.js). A missing database is no database.
    MedsyntaxProtocol.onWorkspaceMessage(window, 'itemState', (state) => setItemDatabase(state.database || null));
});
