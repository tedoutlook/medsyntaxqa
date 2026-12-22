// The WORKSPACE's export and import files (product-development/WORKSPACE-IMPORT-EXPORT.md): its items (title and
// query, in order) and its database choice, as CSV for Excel or as JSON. No DOM: import-export.js does the dialogs,
// the download and the file picker.
//
//   exportFormats                       {csv-semicolon, csv-comma, json}: {extension, mimeType, delimiter}
//   exportText(format, items, database) the file's text (CSV with a BOM, so Excel reads it as UTF-8)
//   defaultFileName(date)               'medsyntax-YYYY-MM-DD-HHmm', in local time, without extension
//   exportFileName(typed, format)       the name typed, cleaned, with the format's extension ('' when blank)
//   fileTooBig(size)                    the error for a file over maxFileBytes, or null
//   readWorkspaceFile(bytes)            {ok: true, format, items, database, skipped, notes} or {ok: false, error}:
//                                       all or nothing. CSV: UTF-8 (with or without BOM), UTF-16 with a BOM or
//                                       Windows-1252; ';', ',' or tab, found from the header; columns by name
//                                       (Title, Query, Database; Number and others ignored). JSON: format
//                                       'medsyntax-workspace', version 1 at most.
//   importedQueries(items, firstNumber, fromPrefix, toPrefix)
//                                       the items' {title, query} as they go into the WORKSPACE from item number
//                                       firstNumber on: references to the file's items follow them, references to
//                                       none become missing (#3?), all written with toPrefix
//
// CSV columns: Number, Title, Query, Database (the database's label on every row, empty for none). A field that
// Excel would take for a formula (starting with =, +, -, @, a tab or a carriage return, after any apostrophes) gets an
// apostrophe in front, which reading takes off again.

import {MedsyntaxDatabases} from '../databases.js';
import {findReferences, renumberText} from '../references.js';

/**
 * An item as it is exported: its title and query as stored.
 * @typedef {object} ExportItem
 * @property {string} title
 * @property {string} query
 */
/**
 * An item read from a file. position: its place in the file, from 1 (the number its references use).
 * @typedef {object} FileItem
 * @property {string} title
 * @property {string} query
 * @property {number} position
 */
/**
 * What a file holds, or why it can't be imported.
 * @typedef {{ok: true, format: 'csv' | 'json', items: FileItem[], database: string | null, skipped: number,
 *     notes: string[]} | {ok: false, error: string}} FileContents
 */
/** @typedef {'csv-semicolon' | 'csv-comma' | 'json'} ExportFormat */
/**
 * @typedef {object} ExportFormatInfo
 * @property {string} extension
 * @property {string} mimeType
 * @property {string} [delimiter] CSV only.
 */

/** The export formats. */
export const exportFormats = /** @type {Record<ExportFormat, ExportFormatInfo>} */ (Object.freeze({
    'csv-semicolon': {extension: 'csv', mimeType: 'text/csv;charset=utf-8', delimiter: ';'},
    'csv-comma': {extension: 'csv', mimeType: 'text/csv;charset=utf-8', delimiter: ','},
    json: {extension: 'json', mimeType: 'application/json;charset=utf-8'},
}));

/** What the JSON says it is. */
export const jsonFormatTag = 'medsyntax-workspace';
/** The newest JSON version this code writes and reads. */
export const jsonVersion = 1;
/** The largest file that is read. */
export const maxFileBytes = 5 * 1024 * 1024;
/** The most items one import brings in. */
export const maxImportItems = 500;

const csvHeader = ['Number', 'Title', 'Query', 'Database'];
const formulaStartRe = /^'*[=+\-@\t\r]/;
const guardedRe = /^'+[=+\-@\t\r]/;
const notAnExport = 'This file is not a MedSyntaxMulti export: it has no Query column. Export a file from '
    + 'MedSyntaxMulti, or give your sheet a column named Query.';

// --- Writing

/**
 * The field with an apostrophe in front if Excel would take it for a formula.
 * @param {string} text
 * @returns {string}
 */
function guarded(text) {
    return formulaStartRe.test(text) ? '\'' + text : text;
}

/**
 * The field without the apostrophe guarded() put in front.
 * @param {string} text
 * @returns {string}
 */
function unguarded(text) {
    return guardedRe.test(text) ? text.slice(1) : text;
}

/**
 * A CSV field, quoted when it must be.
 * @param {string} text
 * @param {string} delimiter
 * @returns {string}
 */
function csvField(text, delimiter) {
    const field = guarded(text);
    const mustQuote = field.includes(delimiter) || /["\r\n]/.test(field) || field !== field.trim();
    return mustQuote ? '"' + field.replace(/"/g, '""') + '"' : field;
}

/**
 * The database's label, or '' for none.
 * @param {string | null} databaseId
 * @returns {string}
 */
function databaseLabel(databaseId) {
    return MedsyntaxDatabases.byId(databaseId)?.label ?? '';
}

/**
 * The CSV text, with a BOM.
 * @param {ExportItem[]} items
 * @param {string | null} databaseId
 * @param {string} delimiter
 * @returns {string}
 */
function csvText(items, databaseId, delimiter) {
    const label = databaseLabel(databaseId);
    const rows = [csvHeader, ...items.map((item, index) => [String(index + 1), item.title, item.query, label])];
    return '\uFEFF' + rows.map((row) => row.map((field) => csvField(field, delimiter)).join(delimiter)).join('\r\n')
        + '\r\n';
}

/**
 * The JSON text.
 * @param {ExportItem[]} items
 * @param {string | null} databaseId
 * @returns {string}
 */
function jsonText(items, databaseId) {
    const database = MedsyntaxDatabases.byId(databaseId)?.id ?? null;
    return JSON.stringify({
        format: jsonFormatTag,
        version: jsonVersion,
        database,
        items: items.map(({title, query}) => ({title, query})),
    }, null, 2) + '\n';
}

/**
 * The text of an export file.
 * @param {ExportFormat} format
 * @param {ExportItem[]} items
 * @param {string | null} databaseId
 * @returns {string}
 */
export function exportText(format, items, databaseId) {
    const {delimiter} = exportFormats[format];
    return delimiter ? csvText(items, databaseId, delimiter) : jsonText(items, databaseId);
}

/**
 * The name an export starts with: medsyntax-YYYY-MM-DD-HHmm, in local time.
 * @param {Date} date
 * @returns {string}
 */
export function defaultFileName(date) {
    /** @type {(number: number) => string} */
    const two = (number) => String(number).padStart(2, '0');
    return 'medsyntax-' + date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate()) + '-'
        + two(date.getHours()) + two(date.getMinutes());
}

/**
 * The name typed, without characters a file name can't have and without an extension of ours, with the format's
 * extension. '' when nothing is left.
 * @param {string} typed
 * @param {ExportFormat} format
 * @returns {string}
 */
export function exportFileName(typed, format) {
    const name = typed
        // eslint-disable-next-line no-control-regex
        .replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, '')
        .trim()
        .replace(/\.(csv|json)$/i, '')
        .replace(/[. ]+$/, '');
    return name === '' ? '' : name + '.' + exportFormats[format].extension;
}

// --- Reading

/**
 * The text of the bytes: UTF-16 or UTF-8 by their BOM, else UTF-8 if it is valid, else Windows-1252 (what Excel
 * writes for "CSV" on Windows and older Macs).
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function decoded(bytes) {
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
        return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
        return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    try {
        // A UTF-8 BOM is taken off by the decoder itself.
        return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    } catch (error) {
        return new TextDecoder('windows-1252').decode(bytes);
    }
}

/**
 * The rows of a CSV text (RFC 4180, with CRLF, LF or CR line ends), or null for a quote that is never closed.
 * A quote in the middle of a field that doesn't start with one is text.
 * @param {string} text
 * @param {string} delimiter
 * @returns {string[][] | null}
 */
export function parseCsv(text, delimiter) {
    /** @type {string[][]} */
    const rows = [];
    /** @type {string[]} */
    let row = [];
    let field = '';
    let index = 0;
    while (index < text.length) {
        if (field === '' && text[index] === '"') {
            // A quoted field, up to its closing quote; what follows it until the delimiter is added as text.
            index++;
            for (;;) {
                const quote = text.indexOf('"', index);
                if (quote === -1) {
                    return null;
                }
                field += text.slice(index, quote);
                index = quote + 1;
                if (text[index] !== '"') {
                    break;
                }
                field += '"';
                index++;
            }
            continue;
        }
        const character = text[index];
        if (character === delimiter) {
            row.push(field);
            field = '';
            index++;
        } else if (character === '\r' || character === '\n') {
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
            index += character === '\r' && text[index + 1] === '\n' ? 2 : 1;
        } else {
            field += character;
            index++;
        }
    }
    if (field !== '' || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

/**
 * The first line of a CSV text, up to the first line end outside quotes.
 * @param {string} text
 * @returns {string}
 */
function firstLine(text) {
    let quoted = false;
    for (let index = 0; index < text.length; index++) {
        if (text[index] === '"') {
            quoted = !quoted;
        } else if (!quoted && (text[index] === '\r' || text[index] === '\n')) {
            return text.slice(0, index);
        }
    }
    return text;
}

/**
 * The column names of a header row, trimmed and in lower case.
 * @param {string[]} header
 * @returns {string[]}
 */
function columnNames(header) {
    return header.map((name) => name.trim().toLowerCase());
}

/**
 * The delimiter of a CSV text: given by a first line sep=<delimiter> (which Excel understands too), else the one
 * of ';', ',' and tab that gives the header a Query column and the most columns. null if none does.
 * @param {string} text
 * @returns {{delimiter: string, body: string} | null}
 */
function csvDelimiter(text) {
    const sep = /^sep=(.)\r?\n?/i.exec(firstLine(text) + '\n');
    if (sep) {
        const body = text.slice(firstLine(text).length).replace(/^\r?\n|^\r/, '');
        return {delimiter: sep[1], body};
    }
    const header = firstLine(text);
    let best = null;
    let bestColumns = 0;
    for (const delimiter of [';', ',', '\t']) {
        const rows = parseCsv(header, delimiter);
        const names = rows && rows[0] ? columnNames(rows[0]) : [];
        if (names.includes('query') && names.length > bestColumns) {
            best = delimiter;
            bestColumns = names.length;
        }
    }
    return best === null ? null : {delimiter: best, body: text};
}

/**
 * A database by its id or label, in any case; undefined for an unknown one.
 * @param {string} name
 * @returns {string | undefined}
 */
function databaseByName(name) {
    const wanted = name.trim().toLowerCase();
    return MedsyntaxDatabases.databases.find((database) => database.id.toLowerCase() === wanted
        || database.label.toLowerCase() === wanted)?.id;
}

/**
 * The database a file names, with notes on what was odd.
 * @param {string[]} names The non-empty names in the file, in order.
 * @param {string[]} notes
 * @returns {string | null}
 */
function fileDatabase(names, notes) {
    // The same database written in two ways (Embase, embase) is one.
    /** @type {Map<string, string>} */
    const distinctNames = new Map();
    names.forEach((name) => {
        const key = databaseByName(name) ?? name.trim().toLowerCase();
        if (!distinctNames.has(key)) {
            distinctNames.set(key, name.trim());
        }
    });
    const distinct = [...distinctNames.values()];
    if (distinct.length === 0) {
        return null;
    }
    if (distinct.length > 1) {
        notes.push('The file names more than one database; the first, ' + distinct[0] + ', is used.');
    }
    const id = databaseByName(distinct[0]);
    if (id === undefined) {
        notes.push('The database ' + distinct[0] + ' is unknown here; the file is read as having no database.');
        return null;
    }
    return id;
}

/**
 * The items of the file in order, with those that have neither a title nor a query left out.
 * @param {{title: string, query: string}[]} rows
 * @returns {{items: FileItem[], skipped: number}}
 */
function keptItems(rows) {
    /** @type {FileItem[]} */
    const items = [];
    rows.forEach(({title, query}, index) => {
        if (title.trim() !== '' || query.trim() !== '') {
            items.push({title, query, position: index + 1});
        }
    });
    return {items, skipped: rows.length - items.length};
}

/**
 * The contents of a file, checked: at least one item, at most maxImportItems.
 * @param {'csv' | 'json'} format
 * @param {{title: string, query: string}[]} rows
 * @param {string | null} database
 * @param {string[]} notes
 * @returns {FileContents}
 */
function checkedContents(format, rows, database, notes) {
    const {items, skipped} = keptItems(rows);
    if (items.length === 0) {
        return {ok: false, error: 'The file has no queries to import.'};
    }
    if (items.length > maxImportItems) {
        return {ok: false, error: 'The file has ' + items.length + ' queries; at most ' + maxImportItems
            + ' can be imported at once.'};
    }
    return {ok: true, format, items, database, skipped, notes};
}

/**
 * The contents of a CSV text.
 * @param {string} text
 * @returns {FileContents}
 */
function readCsv(text) {
    const found = csvDelimiter(text);
    if (!found) {
        return {ok: false, error: notAnExport};
    }
    const rows = parseCsv(found.body, found.delimiter);
    if (!rows) {
        return {ok: false, error: 'The file can\'t be read: a quote (") is opened and never closed.'};
    }
    const names = columnNames(rows[0]);
    const titleColumn = names.indexOf('title');
    const queryColumn = names.indexOf('query');
    const databaseColumn = names.indexOf('database');
    /** @type {(row: string[], column: number) => string} */
    const cell = (row, column) => column === -1 ? '' : unguarded(row[column] ?? '');
    // Rows with nothing in them at all are what Excel leaves at the end; they are not counted as skipped.
    const dataRows = rows.slice(1).filter((row) => row.some((field) => field.trim() !== ''));
    /** @type {string[]} */
    const notes = [];
    const database = fileDatabase(dataRows.map((row) => cell(row, databaseColumn)).filter((name) => name.trim()),
        notes);
    return checkedContents('csv', dataRows.map((row) => ({title: cell(row, titleColumn), query: cell(row, queryColumn)})),
        database, notes);
}

/**
 * The contents of a JSON text.
 * @param {string} text
 * @returns {FileContents}
 */
function readJson(text) {
    const notOurs = {ok: /** @type {false} */ (false), error: 'This JSON file is not a MedSyntaxMulti export.'};
    /** @type {unknown} */
    let data;
    try {
        data = JSON.parse(text);
    } catch (error) {
        return {ok: false, error: 'This JSON file can\'t be read: it is broken.'};
    }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        return notOurs;
    }
    const file = /** @type {Record<string, unknown>} */ (data);
    if (file.format !== jsonFormatTag || !Number.isInteger(file.version) || /** @type {number} */ (file.version) < 1) {
        return notOurs;
    }
    if (/** @type {number} */ (file.version) > jsonVersion) {
        return {ok: false, error: 'This file was made by a newer version of MedSyntaxMulti (format version '
            + file.version + '). Reload the page to get the newest version, and import it again.'};
    }
    if (!Array.isArray(file.items)) {
        return notOurs;
    }
    /** @type {{title: string, query: string}[]} */
    const rows = [];
    for (const [index, item] of file.items.entries()) {
        const {title = '', query} = (typeof item === 'object' && item !== null ? item : {});
        if (typeof query !== 'string' || typeof title !== 'string') {
            return {ok: false, error: 'Query ' + (index + 1) + ' in the file is not valid: it needs a query as text.'};
        }
        rows.push({title, query});
    }
    /** @type {string[]} */
    const notes = [];
    const database = typeof file.database === 'string' && file.database.trim() !== ''
        ? fileDatabase([file.database], notes) : null;
    return checkedContents('json', rows, database, notes);
}

/**
 * Why a file of that size isn't read, or null: so a big file is refused before it is read.
 * @param {number} size In bytes.
 * @returns {{ok: false, error: string} | null}
 */
export function fileTooBig(size) {
    return size > maxFileBytes ? {ok: false, error: 'The file is too big (' + (size / 1024 / 1024).toFixed(1)
        + ' MB); at most ' + (maxFileBytes / 1024 / 1024) + ' MB can be imported.'} : null;
}

/**
 * What a file holds, or why it can't be imported: all or nothing.
 * @param {Uint8Array} bytes
 * @returns {FileContents}
 */
export function readWorkspaceFile(bytes) {
    const tooBig = fileTooBig(bytes.length);
    if (tooBig) {
        return tooBig;
    }
    if (bytes[0] === 0x50 && bytes[1] === 0x4B) { // PK: a zip, which an .xlsx is
        return {ok: false, error: 'This is an Excel workbook, not a CSV file. In Excel, choose File > Save As > '
            + 'CSV UTF-8, and import that file.'};
    }
    const text = decoded(bytes);
    if (text.trim() === '') {
        return {ok: false, error: 'The file is empty.'};
    }
    return /^\s*[{[]/.test(text) ? readJson(text) : readCsv(text);
}

// --- Into the WORKSPACE

/**
 * The items as they go into the WORKSPACE from item number firstNumber on: a reference to an item of the file
 * follows it, a reference to a number the file doesn't have (or to a row that was skipped) becomes missing (#3?),
 * and an earlier missing one (#3?) stays missing (#?), as after a removal. All in the form of toPrefix.
 * @param {FileItem[]} items
 * @param {number} firstNumber
 * @param {string} fromPrefix How the file's database writes references.
 * @param {string} toPrefix How the WORKSPACE's database writes them.
 * @returns {ExportItem[]}
 */
export function importedQueries(items, firstNumber, fromPrefix, toPrefix) {
    /** @type {Map<number, number>} */
    const newNumbers = new Map(items.map((item, index) => [item.position, firstNumber + index]));
    /** @type {Record<string, string>} */
    const mapping = {'*?': '?'};
    items.forEach(({query}) => findReferences(query, fromPrefix).forEach(({key}) => {
        if (/^[0-9]+$/.test(key)) {
            const newNumber = newNumbers.get(Number(key));
            mapping[key] = newNumber === undefined ? key + '?' : String(newNumber);
        }
    }));
    return items.map(({title, query}) => ({title, query: renumberText(query, mapping, [], fromPrefix, toPrefix).text}));
}
