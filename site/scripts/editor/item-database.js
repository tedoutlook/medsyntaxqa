// The database checks in an item: an EDITOR embedded in the WORKSPACE (?ws=<id>). The WORKSPACE chooses one database
// for all its items and sends its id in itemState; the checks are in ../databases.js. Does nothing in an EDITOR that is
// opened directly.

// The id of the WORKSPACE's database, or null: no database, no checks (also before itemState arrives).
let itemDatabase = null;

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
    const found = MedsyntaxDatabases.findings(query, itemDatabase, references);
    databaseWarnings.replaceChildren(...found.map(databaseWarning));
    databaseWarnings.hidden = found.length === 0;
}

// A database (id or null) from the WORKSPACE: in itemState, or at once when it renumbers this item's references
// (renumberItemReferences). Which words are references can change with it (Ovid: 1, EBSCO: S1).
function setItemDatabase(database) {
    if (database === itemDatabase) {
        return;
    }
    itemDatabase = database;
    databaseWarnings.dataset.database = database || '';
    drawDatabaseFindings();
    drawReferences();
}

if (ws) {
    databaseWarnings.id = 'warnings-database';
    databaseWarnings.dataset.database = ''; // the database it checks against
    databaseWarnings.hidden = true;
    document.getElementById(warningAmbiguousAndElementId).after(databaseWarnings);
    document.addEventListener('medsyntax:rendered', drawDatabaseFindings);
    window.addEventListener('message', (event) => {
        // Only the WORKSPACE, from our own origin. A missing database is no database.
        if (event.origin === window.location.origin && event.source === window.parent && event.data
            && event.data.type === 'itemState') {
            setItemDatabase(event.data.payload.database || null);
        }
    });
}
