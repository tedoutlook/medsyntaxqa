// Unit tests for the WORKSPACE's export and import files (site/scripts/workspace/workspace-file.js), without a
// browser: npm run unit-test. Reading files is also tested with the cases in cases/workspace-files.json, which
// playwright/logic-in-browsers.spec.ts runs in every browser (their TextDecoders and regular expressions).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {MedsyntaxDatabases} from '../site/scripts/databases.js';
import {
    defaultFileName, exportFileName, exportFormats, exportText, fileTooBig, importedQueries, jsonFormatTag,
    jsonVersion, maxFileBytes, maxImportItems, parseCsv, readWorkspaceFile,
} from '../site/scripts/workspace/workspace-file.js';
import {expectedPart, expectedWorkspaceFileResult, workspaceFileResult} from './cases/results.js';

/**
 * @import {ExportFormat, ExportItem, FileContents, FileItem} from '../site/scripts/workspace/workspace-file.js'
 */

const cases = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'cases/workspace-files.json'), 'utf8'));
/** @type {ExportFormat[]} */
const formats = ['csv-semicolon', 'csv-comma', 'json'];
const databaseIds = [null, ...MedsyntaxDatabases.databases.map((database) => database.id)];

/**
 * The bytes of a text as UTF-8 (a leading BOM character becomes the UTF-8 BOM).
 * @param {string} text
 */
const bytesOf = (text) => new TextEncoder().encode(text);

/**
 * The contents of a file that must be readable.
 * @param {string} text
 * @returns {FileContents & {ok: true}}
 */
function readable(text) {
    const contents = readWorkspaceFile(bytesOf(text));
    assert.ok(contents.ok, contents.ok ? '' : contents.error);
    return contents;
}

/**
 * The error of a file that must not be readable.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function errorOf(bytes) {
    const contents = readWorkspaceFile(bytes);
    assert.equal(contents.ok, false);
    return contents.ok ? '' : contents.error;
}

/**
 * The items as they come back from a file, with their positions.
 * @param {ExportItem[]} items
 * @returns {FileItem[]}
 */
const withPositions = (items) => items.map(({title, query}, index) => ({title, query, position: index + 1}));

// --- Reading: the cases

for (const one of cases) {
    test(`reading a file: ${one.name}`, () => {
        const expected = expectedWorkspaceFileResult(one);
        assert.deepEqual(expectedPart(workspaceFileResult({readWorkspaceFile}, one), expected), expected);
    });
}

test('every case names a different situation', () => {
    const names = cases.map((/** @type {{name: string}} */ one) => one.name);
    assert.deepEqual(names, [...new Set(names)]);
});

// --- Writing CSV

test('CSV: a BOM, a header row, CRLF line ends, the number of each item and the database label on every row', () => {
    const text = exportText('csv-semicolon', [{title: 'P', query: 'heart OR lung'}, {title: '', query: '#1'}],
        'embase');
    assert.equal(text, '\uFEFFNumber;Title;Query;Database\r\n1;P;heart OR lung;Embase\r\n2;;#1;Embase\r\n');
    assert.equal(exportText('csv-comma', [{title: 'P', query: 'q'}], null), '\uFEFFNumber,Title,Query,Database\r\n1,P,q,\r\n');
});

test('CSV: an empty list is only the header', () => {
    assert.equal(exportText('csv-semicolon', [], null), '\uFEFFNumber;Title;Query;Database\r\n');
});

test('CSV: fields are quoted when they hold the delimiter, a quote, a line end or spaces at either end', () => {
    /** @type {[string, string, string][]} [field, delimiter, as written] */
    const fields = [
        ['a;b', ';', '"a;b"'],
        ['a,b', ',', '"a,b"'],
        ['a,b', ';', 'a,b'], // the other delimiter is text
        ['a;b', ',', 'a;b'],
        ['a\tb', ';', 'a\tb'],
        ['"heart"', ';', '"""heart"""'],
        ['a "b" c', ',', '"a ""b"" c"'],
        ['a\nb', ';', '"a\nb"'],
        ['a\r\nb', ';', '"a\r\nb"'],
        ['a\rb', ';', '"a\rb"'],
        [' a', ';', '" a"'],
        ['a ', ';', '"a "'],
        ['é ≥ 😀', ';', 'é ≥ 😀'],
        ['', ';', ''],
    ];
    for (const [field, delimiter, written] of fields) {
        const format = delimiter === ';' ? 'csv-semicolon' : 'csv-comma';
        const row = exportText(format, [{title: 'T', query: field}], null).split('\r\n').slice(1, -1).join('\r\n');
        assert.equal(row, ['1', 'T', written, ''].join(delimiter), JSON.stringify(field));
    }
});

test('CSV: an apostrophe goes before what Excel would take for a formula, and only there', () => {
    /** @type {[string, string][]} */
    const fields = [
        ['=SUM(A1)', '\'=SUM(A1)'], ['+heart', '\'+heart'], ['-lung', '\'-lung'], ['@x', '\'@x'],
        ['\ttab', '\'\ttab'], ['\'=y', '\'\'=y'], ['\'\'-z', '\'\'\'-z'],
        ['heart=1', 'heart=1'], ['\'hello', '\'hello'], ['a-b', 'a-b'], ['#1', '#1'], ['"=x"', '"""=x"""'],
    ];
    for (const [field, written] of fields) {
        const text = exportText('csv-semicolon', [{title: field, query: 'q'}], null);
        assert.equal(parseCsv(text.slice(1), ';')?.[1][1], written.startsWith('"') ? field : written,
            JSON.stringify(field));
        assert.equal(readable(text).items[0].title, field, JSON.stringify(field));
    }
    // A carriage return at the start is quoted as well as guarded.
    assert.equal(readable(exportText('csv-comma', [{title: '\rx', query: 'q'}], null)).items[0].title, '\rx');
});

test('CSV: every database is written with its label and read back', () => {
    for (const database of MedsyntaxDatabases.databases) {
        const text = exportText('csv-semicolon', [{title: 't', query: 'q'}], database.id);
        assert.ok(text.includes(';' + database.label + '\r\n') || text.includes(';"' + database.label + '"\r\n'),
            database.id);
        assert.equal(readable(text).database, database.id);
    }
    assert.equal(readable(exportText('csv-comma', [{title: 't', query: 'q'}], 'unknown')).database, null);
});

// --- Writing JSON

test('JSON: format, version, database and items, in that order, readable and with unicode as it is', () => {
    const text = exportText('json', [{title: 'P', query: 'é ≥ "x"'}], 'ovid');
    assert.equal(text, '{\n  "format": "medsyntax-workspace",\n  "version": 1,\n  "database": "ovid",\n'
        + '  "items": [\n    {\n      "title": "P",\n      "query": "é ≥ \\"x\\""\n    }\n  ]\n}\n');
    assert.deepEqual(JSON.parse(exportText('json', [], null)),
        {format: jsonFormatTag, version: jsonVersion, database: null, items: []});
    assert.equal(JSON.parse(exportText('json', [], 'unknown')).database, null);
});

test('JSON: only the title and query of an item are written', () => {
    const item = /** @type {ExportItem} */ ({title: 't', query: 'q', position: 3, colour: 'red'});
    assert.deepEqual(JSON.parse(exportText('json', [item], null)).items, [{title: 't', query: 'q'}]);
});

// --- Round trips

/**
 * A pseudo-random number generator, the same every run (mulberry32).
 * @param {number} seed
 * @returns {() => number}
 */
function randomNumbers(seed) {
    let state = seed;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

// What queries and titles can hold, and what is hard for CSV and Excel
const pieces = ['heart', 'lung', ' ', '  ', ';', ',', '\t', '"', '""', '\'', '\n', '\r\n', '\r', '=', '+', '-', '@',
    'é', 'ë', '≥', '–', '“', '”', '‘', '’', '😀', '𝛼', '#1', '#2?', '#?', '1', 'S2', 'AND', 'OR', '(', ')', '[tiab]',
    'sep=;', 'Number', 'Query', '\uFEFF', '{', '['];

/**
 * A random text of pieces.
 * @param {() => number} random
 * @param {number} most
 * @returns {string}
 */
function randomText(random, most) {
    const count = Math.floor(random() * (most + 1));
    return Array.from({length: count}, () => pieces[Math.floor(random() * pieces.length)]).join('');
}

/**
 * Random items, each with something that isn't a space in its title or query (others are skipped on import).
 * @param {() => number} random
 * @returns {ExportItem[]}
 */
function randomItems(random) {
    return Array.from({length: 1 + Math.floor(random() * 8)}, () => {
        const title = randomText(random, 4);
        const query = randomText(random, 10);
        return title.trim() === '' && query.trim() === '' ? {title, query: query + 'x'} : {title, query};
    });
}

test('round trips: every format gives back the items and the database, for random texts and every database', () => {
    const random = randomNumbers(20261222);
    for (let run = 0; run < 400; run++) {
        const items = randomItems(random);
        const database = databaseIds[run % databaseIds.length];
        for (const format of formats) {
            const contents = readable(exportText(format, items, database));
            const label = format + ' ' + JSON.stringify(items);
            assert.deepEqual(contents.items, withPositions(items), label);
            assert.equal(contents.database, database, label);
            assert.equal(contents.format, format === 'json' ? 'json' : 'csv', label);
            assert.equal(contents.skipped, 0, label);
            assert.deepEqual(contents.notes, [], label);
        }
    }
});

test('round trips: a file read back and written again is the same file', () => {
    const random = randomNumbers(7);
    for (let run = 0; run < 100; run++) {
        const items = randomItems(random);
        for (const format of formats) {
            const text = exportText(format, items, 'embase');
            const contents = readable(text);
            assert.equal(exportText(format, contents.items, contents.database), text);
        }
    }
});

test('round trips: clear items are left out, and counted', () => {
    const items = [{title: '', query: ''}, {title: 'b', query: '#1 OR #3'}, {title: ' ', query: '\n'}, {title: 'd', query: ''}];
    for (const format of formats) {
        const contents = readable(exportText(format, items, null));
        assert.deepEqual(contents.items, [{title: 'b', query: '#1 OR #3', position: 2}, {title: 'd', query: '', position: 4}]);
        assert.equal(contents.skipped, 2);
    }
});

// --- Limits

test('a file over the size limit is refused before it is read, and one at the limit is read', () => {
    assert.equal(fileTooBig(maxFileBytes), null);
    const tooBig = fileTooBig(maxFileBytes + 1);
    assert.ok(tooBig && tooBig.error.startsWith('The file is too big (5.0 MB); at most 5 MB'));
    const header = 'Title;Query\n';
    const atLimit = header + 'a;' + 'x'.repeat(maxFileBytes - header.length - 2);
    assert.equal(bytesOf(atLimit).length, maxFileBytes);
    assert.equal(readable(atLimit).items[0].query.length, maxFileBytes - header.length - 2);
    assert.match(errorOf(bytesOf(atLimit + 'y')), /^The file is too big/);
});

test('at most maxImportItems items, also after the clear ones are left out; nothing partial', () => {
    /** @type {(count: number) => ExportItem[]} */
    const many = (count) => Array.from({length: count}, (unused, index) => ({title: '', query: 'q' + index}));
    for (const format of formats) {
        assert.equal(readable(exportText(format, many(maxImportItems), null)).items.length, maxImportItems);
        assert.equal(errorOf(bytesOf(exportText(format, many(maxImportItems + 1), null))),
            'The file has ' + (maxImportItems + 1) + ' queries; at most ' + maxImportItems + ' can be imported at once.');
        const withClear = [...many(maxImportItems), {title: '', query: ''}, {title: ' ', query: ' '}];
        assert.equal(readable(exportText(format, withClear, null)).skipped, 2);
    }
});

// --- parseCsv

test('parseCsv: rows and fields as RFC 4180, with any line end, and null for an unclosed quote', () => {
    assert.deepEqual(parseCsv('a;b\r\nc;d', ';'), [['a', 'b'], ['c', 'd']]);
    assert.deepEqual(parseCsv('a;b\nc;d\n', ';'), [['a', 'b'], ['c', 'd']]);
    assert.deepEqual(parseCsv('a;b\rc;d\r', ';'), [['a', 'b'], ['c', 'd']]);
    assert.deepEqual(parseCsv('a;;\n;', ';'), [['a', '', ''], ['', '']]);
    assert.deepEqual(parseCsv('"a;b";"c""d";""\n', ';'), [['a;b', 'c"d', '']]);
    assert.deepEqual(parseCsv('"a\r\nb"', ','), [['a\r\nb']]);
    assert.deepEqual(parseCsv('\n\n', ','), [[''], ['']]);
    assert.deepEqual(parseCsv('', ','), []);
    assert.equal(parseCsv('"a', ','), null);
    assert.equal(parseCsv('a,"b""', ','), null);
});

// --- Into the WORKSPACE

test('importedQueries: references follow their items to the numbers they get', () => {
    const items = [{title: 'a', query: 'heart', position: 1}, {title: 'b', query: 'lung', position: 2},
        {title: 'c', query: '#1 AND #2', position: 3}];
    assert.deepEqual(importedQueries(items, 1, '#', '#').map(({query}) => query), ['heart', 'lung', '#1 AND #2']);
    assert.deepEqual(importedQueries(items, 5, '#', '#').map(({query}) => query), ['heart', 'lung', '#5 AND #6']);
    assert.deepEqual(importedQueries(items, 5, '#', '#').map(({title}) => title), ['a', 'b', 'c']);
});

test('importedQueries: #1 and #2 swapping places don\'t run into each other', () => {
    const items = [{title: '', query: '#2', position: 1}, {title: '', query: '#1', position: 2}];
    assert.deepEqual(importedQueries(items, 2, '#', '#').map(({query}) => query), ['#3', '#2']);
});

test('importedQueries: references to a number the file doesn\'t have, or to a skipped row, become missing', () => {
    const items = [{title: '', query: '#1 OR #2 OR #9', position: 1}, {title: '', query: '#1', position: 3}];
    assert.deepEqual(importedQueries(items, 4, '#', '#').map(({query}) => query), ['#4 OR #2? OR #9?', '#4']);
});

test('importedQueries: references that were already missing stay missing, without a number', () => {
    const items = [{title: '', query: '#1? OR #? OR #1', position: 1}];
    assert.deepEqual(importedQueries(items, 3, '#', '#').map(({query}) => query), ['#? OR #? OR #3']);
});

test('importedQueries: references are written in the form of the WORKSPACE\'s database', () => {
    const items = [{title: '', query: 'heart', position: 1}, {title: '', query: '(1 OR 1) AND lung', position: 2}];
    const ovid = MedsyntaxDatabases.referencePrefix('ovid');
    const ebsco = MedsyntaxDatabases.referencePrefix('ebsco');
    /** @type {[string, string, number, string][]} [from, to, first number, second query] */
    const pairs = [
        ['#', '#', 1, '(1 OR 1) AND lung'], // a bare number is no reference with '#'
        [ovid, ovid, 1, '(1 OR 1) AND lung'],
        [ovid, '#', 1, '(#1 OR #1) AND lung'],
        [ovid, ebsco, 3, '(S3 OR S3) AND lung'],
        [ovid, ovid, 7, '(7 OR 7) AND lung'],
    ];
    for (const [from, to, first, query] of pairs) {
        assert.equal(importedQueries(items, first, from, to)[1].query, query, from + ' → ' + to);
    }
    const hashItems = [{title: '', query: 'heart', position: 1}, {title: '', query: '#1 OR S1', position: 2}];
    assert.equal(importedQueries(hashItems, 2, '#', ovid)[1].query, '2 OR S1'); // S1 is no reference with '#'
    assert.equal(importedQueries(hashItems, 2, ebsco, '#')[1].query, '#2 OR #2');
    // In Ovid, a bare number between words is no reference, and stays as it is.
    assert.equal(importedQueries([{title: '', query: 'type 2 diabetes', position: 1}], 4, ovid, ovid)[0].query,
        'type 2 diabetes');
});

test('importedQueries: an empty list stays empty', () => {
    assert.deepEqual(importedQueries([], 1, '#', '#'), []);
});

test('importedQueries after reading: references in an export of any database come back to the right items', () => {
    for (const database of databaseIds) {
        const prefix = MedsyntaxDatabases.referencePrefix(database);
        const items = [{title: 'a', query: 'heart'}, {title: 'b', query: 'lung'}, {title: 'c', query: `(${prefix}1 OR ${prefix}2)`}];
        for (const format of formats) {
            const contents = readable(exportText(format, items, database));
            const queries = importedQueries(contents.items, 11, prefix, '#').map(({query}) => query);
            assert.equal(queries[2], '(#11 OR #12)', format + ' ' + database);
        }
    }
});

// --- File names

test('defaultFileName: medsyntax-, the date and the time, two digits each', () => {
    assert.equal(defaultFileName(new Date(2026, 0, 2, 3, 4)), 'medsyntax-2026-01-02-0304');
    assert.equal(defaultFileName(new Date(2026, 11, 22, 0, 0)), 'medsyntax-2026-12-22-0000');
    assert.equal(defaultFileName(new Date(2026, 11, 31, 23, 59, 59)), 'medsyntax-2026-12-31-2359');
});

test('exportFileName: the extension of the format, once', () => {
    assert.equal(exportFileName('strategy', 'csv-semicolon'), 'strategy.csv');
    assert.equal(exportFileName('strategy', 'csv-comma'), 'strategy.csv');
    assert.equal(exportFileName('strategy', 'json'), 'strategy.json');
    assert.equal(exportFileName('strategy.csv', 'csv-semicolon'), 'strategy.csv');
    assert.equal(exportFileName('strategy.CSV', 'json'), 'strategy.json');
    assert.equal(exportFileName('strategy.json', 'csv-comma'), 'strategy.csv');
    assert.equal(exportFileName('strategy.v2', 'json'), 'strategy.v2.json');
    assert.equal(exportFileName('strategy.txt', 'json'), 'strategy.txt.json');
});

test('exportFileName: no characters a file name can\'t have, no spaces or dots at the ends, \'\' when nothing is left', () => {
    assert.equal(exportFileName('a/b\\c:d*e?f"g<h>i|j', 'json'), 'abcdefghij.json');
    assert.equal(exportFileName('  heart failure  ', 'json'), 'heart failure.json');
    assert.equal(exportFileName('strategy. . ', 'json'), 'strategy.json');
    assert.equal(exportFileName('tab\there\u0000\u001f\u007f', 'json'), 'tabhere.json');
    assert.equal(exportFileName('Patiënten ≥ 65 😀', 'csv-comma'), 'Patiënten ≥ 65 😀.csv');
    for (const blank of ['', '   ', '.csv', ' .json ', '/:*?', '...']) {
        assert.equal(exportFileName(blank, 'csv-semicolon'), '', JSON.stringify(blank));
    }
});

test('exportFormats: two CSV formats with their delimiters, and JSON', () => {
    assert.deepEqual(Object.keys(exportFormats), formats);
    assert.equal(exportFormats['csv-semicolon'].delimiter, ';');
    assert.equal(exportFormats['csv-comma'].delimiter, ',');
    assert.equal(exportFormats.json.delimiter, undefined);
    assert.match(exportFormats.json.mimeType, /^application\/json/);
    assert.match(exportFormats['csv-comma'].mimeType, /^text\/csv/);
});
