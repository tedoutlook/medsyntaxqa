// The WORKSPACE's Export and Import buttons, in the header section "Links, colours, import/export & help"
// (product-development/WORKSPACE-IMPORT-EXPORT.md), and their dialogs. The files themselves: workspace-file.js.
// Like every WORKSPACE button, they wait while an item has a scope edit open (unfinished-edit.js).
//
// Export: a dialog with the format (Excel with semicolons, Excel with commas, JSON; the last one is remembered) and
// the file name, then a download. Import: a file picker, then a dialog that says what the file holds and asks to
// append its queries or replace all (only Import when every item is clear), and which database to keep when the
// file's differs. A file that can't be imported changes nothing: the dialog says why.

import {MedsyntaxDatabases} from '../databases.js';
import {allItemsClear, chosenDatabase, exportedState, importItems} from './workspace.js';
import {defaultFileName, exportFileName, exportFormats, exportText, fileTooBig, readWorkspaceFile}
    from './workspace-file.js';

/**
 * @import {ExportFormat, FileContents} from './workspace-file.js'
 */

const exportFormatKey = 'medsyntaxqa-export-format';

/**
 * An element that is always in the page.
 * @template {HTMLElement} T
 * @param {string} id
 * @returns {T}
 */
const pageElement = (id) => /** @type {T} */ (document.getElementById(id));

const exportDialog = /** @type {HTMLDialogElement} */ (pageElement('export-dialog'));
const exportFileNameInput = /** @type {HTMLInputElement} */ (pageElement('export-file-name'));
const exportConfirm = /** @type {HTMLButtonElement} */ (pageElement('export-confirm'));
const importDialog = /** @type {HTMLDialogElement} */ (pageElement('import-dialog'));
const importFileInput = /** @type {HTMLInputElement} */ (pageElement('import-file'));

/** Whether the export or the import dialog is open. */
export function importExportDialogIsOpen() {
    return exportDialog.open || importDialog.open;
}

/**
 * @param {number} count
 * @returns {string}
 */
function queries(count) {
    return count + (count === 1 ? ' query' : ' queries');
}

// --- Export

/** @returns {NodeListOf<HTMLInputElement>} */
function formatRadios() {
    return document.querySelectorAll('input[name="export-format"]');
}

/** @returns {ExportFormat} */
function chosenFormat() {
    const checked = [...formatRadios()].find((radio) => radio.checked);
    return /** @type {ExportFormat} */ (checked ? checked.value : 'csv-semicolon');
}

function rememberedFormat() {
    try {
        return localStorage.getItem(exportFormatKey);
    } catch (error) { // storage is blocked
        return null;
    }
}

/** @param {ExportFormat} format */
function rememberFormat(format) {
    try {
        localStorage.setItem(exportFormatKey, format);
    } catch (error) {
        // storage is blocked: the choice lasts until the page closes
    }
}

/** The extension next to the name, and Export only with a name. */
function refreshExportName() {
    pageElement('export-extension').textContent = '.' + exportFormats[chosenFormat()].extension;
    exportConfirm.disabled = exportFileName(exportFileNameInput.value, chosenFormat()) === '';
}

function openExportDialog() {
    const count = exportedState().items.length;
    const countElement = pageElement('export-count');
    countElement.textContent = queries(count);
    countElement.dataset.count = String(count);
    const remembered = rememberedFormat();
    const radio = [...formatRadios()].find((candidate) => candidate.value === remembered);
    if (radio) {
        radio.checked = true;
    }
    exportFileNameInput.value = defaultFileName(new Date());
    refreshExportName();
    exportDialog.returnValue = '';
    exportDialog.showModal();
}

/**
 * Downloads the text as a file.
 * @param {string} text
 * @param {string} fileName
 * @param {string} mimeType
 */
function download(text, fileName, mimeType) {
    const url = URL.createObjectURL(new Blob([text], {type: mimeType}));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    // Some browsers read it after the click has returned.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function exportFile() {
    const format = chosenFormat();
    const fileName = exportFileName(exportFileNameInput.value, format);
    if (fileName === '') {
        return;
    }
    rememberFormat(format);
    const {items, database} = exportedState();
    download(exportText(format, items, database), fileName, exportFormats[format].mimeType);
}

// --- Import

/** @type {{contents: FileContents & {ok: true}, fileName: string} | null} */
let pendingImport = null;

/**
 * The label of a database, or 'No database'.
 * @param {string | null} databaseId
 * @returns {string}
 */
function databaseName(databaseId) {
    return MedsyntaxDatabases.byId(databaseId)?.label ?? 'No database';
}

/**
 * Shows the import dialog for a file that can't be imported.
 * @param {string} fileName
 * @param {string} error
 */
function showImportError(fileName, error) {
    pendingImport = null;
    importDialog.dataset.state = 'error';
    pageElement('import-title').textContent = 'Can\'t import ' + fileName;
    pageElement('import-text').textContent = error + ' Nothing has changed.';
    pageElement('import-notes').replaceChildren();
    pageElement('import-database').hidden = true;
    pageElement('import-replace-warning').hidden = true;
    ['import-append', 'import-replace', 'import-only'].forEach((id) => {
        pageElement(id).hidden = true;
    });
    pageElement('import-cancel').textContent = 'OK';
    importDialog.returnValue = '';
    importDialog.showModal();
}

/**
 * Shows the import dialog for a file that can be imported.
 * @param {string} fileName
 * @param {FileContents & {ok: true}} contents
 */
function showImportChoice(fileName, contents) {
    pendingImport = {contents, fileName};
    importDialog.dataset.state = 'choice';
    const clear = allItemsClear();
    pageElement('import-title').textContent = 'Import ' + queries(contents.items.length);
    pageElement('import-text').textContent = queries(contents.items.length) + ' from ' + fileName + '.'
        + (contents.skipped ? ' ' + contents.skipped + (contents.skipped === 1 ? ' row has' : ' rows have')
            + ' no title or query and ' + (contents.skipped === 1 ? 'is' : 'are') + ' left out.' : '');
    pageElement('import-notes').replaceChildren(...contents.notes.map((note) => {
        const element = document.createElement('li');
        element.textContent = note;
        return element;
    }));
    const workspaceDatabase = chosenDatabase();
    const askDatabase = contents.database !== null && contents.database !== workspaceDatabase;
    pageElement('import-database').hidden = !askDatabase;
    if (askDatabase) {
        pageElement('import-database-file').textContent = databaseName(contents.database) + ', the file\'s';
        pageElement('import-database-workspace').textContent = databaseName(workspaceDatabase) + ', as now';
        // Keep the WORKSPACE's own, unless it has none.
        /** @type {HTMLInputElement} */ (pageElement(workspaceDatabase === null ? 'import-database-choice-file'
            : 'import-database-choice-workspace')).checked = true;
    }
    pageElement('import-replace-warning').hidden = clear;
    pageElement('import-append').hidden = clear;
    pageElement('import-replace').hidden = clear;
    pageElement('import-only').hidden = !clear;
    pageElement('import-cancel').textContent = 'Cancel';
    importDialog.returnValue = '';
    importDialog.showModal();
}

const unreadableFileError = 'The file can\'t be read: it may have been moved or changed after it was chosen.';

/** @param {File} file */
async function readChosenFile(file) {
    const tooBig = fileTooBig(file.size);
    let bytes = new Uint8Array(0);
    if (!tooBig) {
        try {
            bytes = new Uint8Array(await file.arrayBuffer());
        } catch (error) {
            // Moved, deleted or changed after it was chosen, or no permission to read it
            showImportError(file.name, unreadableFileError);
            return;
        }
    }
    const contents = tooBig || readWorkspaceFile(bytes);
    if (contents.ok) {
        showImportChoice(file.name, contents);
    } else {
        showImportError(file.name, contents.error);
    }
}

function finishImport() {
    const choice = importDialog.returnValue;
    const pending = pendingImport;
    pendingImport = null;
    if (!pending || !['append', 'replace', 'import'].includes(choice)) {
        return;
    }
    const {contents} = pending;
    const keepFile = !pageElement('import-database').hidden
        && /** @type {HTMLInputElement} */ (pageElement('import-database-choice-file')).checked;
    importItems(contents.items, contents.database, {
        replace: choice !== 'append',
        database: keepFile ? contents.database : chosenDatabase(),
    });
}

/** The Export and Import buttons and their dialogs. */
export function setUpImportExport() {
    pageElement('export-button').addEventListener('click', openExportDialog);
    formatRadios().forEach((radio) => radio.addEventListener('change', refreshExportName));
    exportFileNameInput.addEventListener('input', refreshExportName);
    exportDialog.addEventListener('close', () => {
        if (exportDialog.returnValue === 'export') {
            exportFile();
        }
    });

    pageElement('import-button').addEventListener('click', () => importFileInput.click());
    importFileInput.addEventListener('change', () => {
        const file = importFileInput.files && importFileInput.files[0];
        // The same file can be chosen again.
        importFileInput.value = '';
        if (file) {
            readChosenFile(file);
        }
    });
    importDialog.addEventListener('close', finishImport);
}
