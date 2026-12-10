// What our scripts make of a case in this folder. The unit tests run these functions in Node, and
// playwright/logic-in-browsers.spec.ts runs them in every browser, on the same cases.
//
// Each function is sent to the browser as text, so it uses only its arguments: the exports of our modules, and one
// case. A result has every property a case can expect.

// A case of editor.json, in the steps of syntaxCheck (editor/editor.js) when the query box is left:
//   clean         the query after clean-up
//   replaced      the kinds of quotes that were replaced: 'double', 'single'
//   parts         the number of parts of the tree per kind, without plain text: {term: 2, AND: 1, 'unpaired (': 1}
//   nestedGroups  the number of groups inside another group
//   terms, quotes, fields   their texts, with their spaces
//   warnings      the keys of the warnings, in order
//   ambiguous     the number of ANDs and ORs that are marked as ambiguous
//   treeText      the text of the whole tree
export function editorResult({MedsyntaxCleanQuery, MedsyntaxParser, MedsyntaxRules}, {query}) {
    const {parse, findNodes, treeText} = MedsyntaxParser;
    const cleaned = MedsyntaxCleanQuery.clean(query, {collapseSpaces: true});
    const tree = parse(cleaned.text);
    const findings = MedsyntaxRules.check({text: cleaned.text, tree});

    const ofType = (container, type) => findNodes(container, (node) => node !== container && node.type === type);
    const parts = {};
    findNodes(tree, (node) => node.type !== 'query' && node.type !== 'text').forEach((node) => {
        const kind = {
            'operator': node.operator,
            'double-operator': 'double ' + node.operator,
            'unpaired-bracket': 'unpaired ' + node.text,
        }[node.type] || node.type;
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
            and: ambiguous.flatMap((finding) => finding.and).length,
            or: ambiguous.flatMap((finding) => finding.or).length,
        },
        treeText: treeText(tree),
    };
}

// A case of databases.json, in the steps of an item (drawDatabaseFindings in editor/item-database.js):
//   label     the name of the database
//   findings  the keys of its findings, in order
export function databaseResult({MedsyntaxCleanQuery, MedsyntaxDatabases, MedsyntaxRules, findReferences}, {database, query}) {
    const {text} = MedsyntaxCleanQuery.clean(query);
    const references = findReferences(text, MedsyntaxDatabases.referencePrefix(database));
    return {
        label: MedsyntaxDatabases.byId(database).label,
        findings: MedsyntaxRules.check({text, database, references}, 'database').map((finding) => finding.key),
    };
}

// A case of references.json: the queries of all items, with a database (or none) and a mapping of their numbers.
// Each property has one value per query:
//   references   the references in it, as written
//   beforeComma  what would be references but for the comma or semicolon after them
//   renumbered   the query after the mapping (without one: as its database writes references)
//   problems     {key: problem} of the references with a problem
//   full         the query with the full queries of its references in it, '' if there is a problem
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

// What a case expects: its own properties, and those that are the same in most cases.
export function expectedEditorResult({query, name, ...expected}) {
    const clean = expected.clean ?? query;
    return {clean, replaced: [], ambiguous: {and: 0, or: 0}, treeText: clean, ...expected};
}

export function expectedDatabaseResult({label, findings}) {
    return {label, findings};
}

export function expectedReferencesResult({name, database, queries, mapping, ...expected}) {
    return {beforeComma: queries.map(() => []), renumbered: queries, ...expected};
}

// Only the properties of the result that the case expects
export function expectedPart(result, expected) {
    return Object.fromEntries(Object.keys(expected).map((key) => [key, result[key]]));
}
