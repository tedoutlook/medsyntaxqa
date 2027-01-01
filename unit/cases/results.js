// What our scripts make of a case in this folder. The unit tests run these functions in Node, and
// playwright/logic-in-browsers.spec.ts runs them in every browser, on the same cases.
//
// Each function is sent to the browser as text, so it uses only its arguments: the exports of our modules, and one
// case. A result has every property a case can expect.

/**
 * @import {MedsyntaxCleanQuery} from '../../site/scripts/core/clean-query.js'
 * @import {MedsyntaxParser, Node} from '../../site/scripts/core/parser.js'
 * @import {MedsyntaxRules} from '../../site/scripts/core/rules/index.js'
 * @import {MedsyntaxDatabases, Database} from '../../site/scripts/databases.js'
 * @import * as References from '../../site/scripts/references.js'
 * @import * as WorkspaceFile from '../../site/scripts/workspace/workspace-file.js'
 */

/**
 * A case of editor.json: its name and query, and the properties of the result it expects.
 * @typedef {{name: string, query: string} & Record<string, unknown>} EditorCase
 */
/**
 * A case of databases.json.
 * @typedef {{database: string, label: string, query: string, findings: string[], operators?: string[],
 *     clean?: string}} DatabaseCase
 */
/**
 * A case of references.json: the queries, a database and a mapping, and the properties of the result it expects.
 * @typedef {{name: string, database?: string | null, queries: string[], mapping?: Record<string, string>}
 *     & Record<string, unknown>} ReferencesCase
 */

/**
 * A case of workspace-files.json: a file's text, the bytes it is written as (encoding), and the properties of the
 * result it expects.
 * @typedef {{name: string, text: string, encoding?: string} & Record<string, unknown>} WorkspaceFileCase
 */

// A case of editor.json, in the steps of syntaxCheck (editor/editor.js) when the query box is left:
//   clean         the query after clean-up
//   replaced      the kinds of quotes that were replaced: 'double', 'single'
//   parts         the number of parts of the tree per kind, without plain text: {term: 2, AND: 1, 'unpaired (': 1}
//   nestedGroups  the number of groups inside another group
//   terms, quotes, fields   their texts, with their spaces
//   warnings      the keys of the warnings, in order
//   ambiguous     the number of ANDs and ORs that are marked as ambiguous
//   treeText      the text of the whole tree
/**
 * @param {{MedsyntaxCleanQuery: typeof MedsyntaxCleanQuery, MedsyntaxParser: typeof MedsyntaxParser,
 *     MedsyntaxRules: typeof MedsyntaxRules}} modules
 * @param {EditorCase} editorCase
 */
export function editorResult({MedsyntaxCleanQuery, MedsyntaxParser, MedsyntaxRules}, {query}) {
    const {parse, findNodes, treeText} = MedsyntaxParser;
    const cleaned = MedsyntaxCleanQuery.clean(query, {collapseSpaces: true});
    const tree = parse(cleaned.text);
    const findings = MedsyntaxRules.check({text: cleaned.text, tree});

    const ofType = (/** @type {Node} */ container, /** @type {string} */ type) =>
        findNodes(container, (node) => node !== container && node.type === type);
    /** @type {Record<string, number>} */
    const parts = {};
    findNodes(tree, (node) => node.type !== 'query' && node.type !== 'text').forEach((node) => {
        /** @type {Record<string, string | undefined>} */
        const kinds = {
            'operator': node.operator,
            'double-operator': 'double ' + node.operator,
            'unpaired-bracket': 'unpaired ' + node.text,
        };
        const kind = kinds[node.type] || node.type;
        parts[kind] = (parts[kind] || 0) + 1;
    });
    const ambiguous = findings.filter((finding) => finding.key === 'ambiguous-and');
    return {
        clean: cleaned.text,
        replaced: [...(cleaned.replacedDoubleQuotes ? ['double'] : []), ...(cleaned.replacedSingleQuotes ? ['single'] : [])],
        parts,
        nestedGroups: new Set(ofType(tree, 'group').flatMap((group) => ofType(group, 'group'))).size,
        terms: ofType(tree, 'term').map(treeText),
        quotes: ofType(tree, 'quote').map(treeText),
        fields: ofType(tree, 'field').map(treeText),
        warnings: findings.map((finding) => finding.key),
        ambiguous: {
            and: ambiguous.flatMap((finding) => finding.and ?? []).length,
            or: ambiguous.flatMap((finding) => finding.or ?? []).length,
        },
        treeText: treeText(tree),
    };
}

// A case of databases.json, in the steps of an item (drawDatabaseFindings in editor/item-database.js):
//   label     the name of the database
//   findings  the keys of its findings, in order
//   clean     the query after the clean-up of a finished action, which depends on the database (Ichushi-Web)
//   operators the texts of what the visualisation shows as operators: AND, OR, NOT, proximity, and Ovid's /freq=3
/**
 * @param {{MedsyntaxCleanQuery: typeof MedsyntaxCleanQuery, MedsyntaxDatabases: typeof MedsyntaxDatabases,
 *     MedsyntaxParser: typeof MedsyntaxParser,
 *     MedsyntaxRules: typeof MedsyntaxRules, findReferences: typeof References.findReferences}} modules
 * @param {DatabaseCase} databaseCase
 */
export function databaseResult({MedsyntaxCleanQuery, MedsyntaxDatabases, MedsyntaxParser, MedsyntaxRules, findReferences},
    {database, query}) {
    const {text} = MedsyntaxCleanQuery.clean(query, {halfWidth: MedsyntaxDatabases.halfWidth(database)});
    const references = findReferences(text, MedsyntaxDatabases.referencePrefix(database));
    return {
        clean: text,
        // Every case names a database.
        label: /** @type {Database} */ (MedsyntaxDatabases.byId(database)).label,
        findings: MedsyntaxRules.check({text, database, references}, 'database').map((finding) => finding.key),
        operators: MedsyntaxParser.findNodes(MedsyntaxParser.parse(text, MedsyntaxDatabases.operators(database)),
            ({type, text}) => type === 'operator' || type === 'proximity' || (type === 'field' && /=/.test(text ?? '')))
            .map(({text}) => /** @type {string} */ (text).trim()),
    };
}

// A case of references.json: the queries of all items, with a database (or none) and a mapping of their numbers.
// Each property has one value per query:
//   references   the references in it, as written
//   beforeComma  what would be references but for the comma or semicolon after them
//   renumbered   the query after the mapping (without one: as its database writes references)
//   problems     {key: problem} of the references with a problem
//   full         the query with the full queries of its references in it, '' if there is a problem
/**
 * @param {{MedsyntaxDatabases: typeof MedsyntaxDatabases, findReferences: typeof References.findReferences,
 *     referencesBeforeComma: typeof References.referencesBeforeComma, renumberText: typeof References.renumberText,
 *     resolveQueries: typeof References.resolveQueries}} modules
 * @param {ReferencesCase} referencesCase
 */
export function referencesResult({MedsyntaxDatabases, findReferences, referencesBeforeComma, renumberText, resolveQueries},
    {database = null, queries, mapping = {}}) {
    const prefix = MedsyntaxDatabases.referencePrefix(database);
    const resolved = resolveQueries(queries, prefix);
    return {
        references: queries.map((query) => findReferences(query, prefix).map(({start, end}) => query.slice(start, end))),
        beforeComma: queries.map((query) => referencesBeforeComma(query, prefix)),
        renumbered: queries.map((query) => renumberText(query, mapping, [], prefix).text),
        problems: resolved.map(({references}) => Object.fromEntries(Object.entries(references).filter(([, problem]) => problem))),
        full: resolved.map(({full}) => full),
    };
}

// A case of workspace-files.json: the text as bytes, as a file in that encoding would hold them, then read by
// readWorkspaceFile (workspace/workspace-file.js). Encodings: utf-8 (the default), utf-8-bom, windows-1252 (only
// its characters), utf-16le-bom, utf-16be-bom, and bytes (each character one byte, for files that aren't text).
//   ok, error     whether it can be imported, and why not
//   format, database, skipped, notes
//   items         [title, query, position] per item
/**
 * @param {{readWorkspaceFile: typeof WorkspaceFile.readWorkspaceFile}} modules
 * @param {WorkspaceFileCase} workspaceFileCase
 */
export function workspaceFileResult({readWorkspaceFile}, {text, encoding = 'utf-8'}) {
    // Windows-1252 between 0x80 and 0x9f; elsewhere it is Latin-1. Undefined there: 81, 8D, 8F, 90 and 9D.
    const windows1252 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f'
        + '\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
    /** @type {(text: string, bigEndian: boolean) => number[]} */
    const utf16 = (text, bigEndian) => [...text].flatMap((character) => {
        const units = [];
        for (let index = 0; index < character.length; index++) {
            const unit = character.charCodeAt(index);
            units.push(...(bigEndian ? [unit >> 8, unit & 0xff] : [unit & 0xff, unit >> 8]));
        }
        return units;
    });
    /** @type {Record<string, () => number[]>} */
    const encoders = {
        'utf-8': () => [...new TextEncoder().encode(text)],
        'utf-8-bom': () => [0xef, 0xbb, 0xbf, ...new TextEncoder().encode(text)],
        'windows-1252': () => [...text].map((character) => {
            const code = character.charCodeAt(0);
            const high = windows1252.indexOf(character);
            if (high !== -1) {
                return 0x80 + high;
            }
            if (code > 0xff) {
                throw new Error('not in Windows-1252: ' + character);
            }
            return code;
        }),
        'utf-16le-bom': () => [0xff, 0xfe, ...utf16(text, false)],
        'utf-16be-bom': () => [0xfe, 0xff, ...utf16(text, true)],
        bytes: () => [...text].map((character) => character.charCodeAt(0) & 0xff),
    };
    const contents = readWorkspaceFile(new Uint8Array(encoders[encoding]()));
    if (!contents.ok) {
        return {ok: false, error: contents.error};
    }
    return {
        ok: true,
        format: contents.format,
        items: contents.items.map(({title, query, position}) => [title, query, position]),
        database: contents.database,
        skipped: contents.skipped,
        notes: contents.notes,
    };
}

// What a case expects: its own properties, and those that are the same in most cases.
/** @param {EditorCase} editorCase */
export function expectedEditorResult({query, name, ...expected}) {
    const clean = expected.clean ?? query;
    return {clean, replaced: [], ambiguous: {and: 0, or: 0}, treeText: clean, ...expected};
}

/** @param {DatabaseCase} databaseCase */
export function expectedDatabaseResult({label, query, findings, operators, clean = query}) {
    return {label, findings, clean, ...(operators && {operators})};
}

/** @param {ReferencesCase} referencesCase */
export function expectedReferencesResult({name, database, queries, mapping, ...expected}) {
    return {beforeComma: queries.map(() => []), renumbered: queries, ...expected};
}

/** @param {WorkspaceFileCase} workspaceFileCase */
export function expectedWorkspaceFileResult({name, text, encoding, ...expected}) {
    if (expected.error) {
        return {ok: false, ...expected};
    }
    return {ok: true, format: 'csv', database: null, skipped: 0, notes: [], ...expected};
}

// Only the properties of the result that the case expects
/**
 * @param {object} result
 * @param {object} expected
 */
export function expectedPart(result, expected) {
    return Object.fromEntries(Object.keys(expected).map((key) => [key, /** @type {Record<string, unknown>} */ (result)[key]]));
}
