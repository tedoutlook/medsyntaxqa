// Unit tests for the WORKSPACE's example searches (site/scripts/workspace/examples.js), without a browser:
// npm run unit-test

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxCleanQuery} from '../site/scripts/core/clean-query.js';
import {MedsyntaxParser} from '../site/scripts/core/parser.js';
import {MedsyntaxRules} from '../site/scripts/core/rules/index.js';
import {MedsyntaxDatabases} from '../site/scripts/databases.js';
import {findReferences, renumberText, resolveQueries} from '../site/scripts/references.js';
import {MedsyntaxExamples} from '../site/scripts/workspace/examples.js';

const {pico, multiline} = MedsyntaxExamples;
const databaseIds = MedsyntaxDatabases.databases.map(({id}) => id);

/**
 * The keys of every warning an item would show for this query in this database.
 * @param {string} query
 * @param {string | null} database
 */
function warnings(query, database) {
    const references = findReferences(query, MedsyntaxDatabases.referencePrefix(database));
    const tree = MedsyntaxParser.parse(query, MedsyntaxDatabases.operators(database));
    const checked = {text: query, tree, database, references};
    return [...MedsyntaxRules.check(checked), ...MedsyntaxRules.check(checked, 'database')].map(({key, text}) => text ?? key);
}

for (const database of [null, ...databaseIds]) {
    test(`the examples for ${database} give no warnings, and their references work`, () => {
        const prefix = MedsyntaxDatabases.referencePrefix(database);
        for (const [example, count] of /** @type {const} */ ([[pico(database), 4], [multiline(database), 9]])) {
            assert.equal(example.length, count);
            // As showExample in workspace.js writes them
            const queries = example.map(([, query]) => renumberText(query, {}, [], '#', prefix).text);
            for (const query of queries) {
                assert.deepEqual(warnings(query, database), [], query);
                assert.equal(MedsyntaxCleanQuery.clean(query,
                    {collapseSpaces: true, halfWidth: MedsyntaxDatabases.halfWidth(database)}).text, query);
            }
            const resolved = resolveQueries(queries, prefix);
            assert.deepEqual(resolved.flatMap(({references}) => Object.values(references).filter(Boolean)), []);
        }
    });
}

test('every database has its own examples; without one, or with an unknown one, they are PubMed\'s', () => {
    for (const example of [pico, multiline]) {
        assert.equal(new Set(databaseIds.map((id) => JSON.stringify(example(id)))).size, databaseIds.length);
        assert.deepEqual(example(null), example('pubmed'));
        assert.deepEqual(example('unknown'), example('pubmed'));
    }
});

test('the examples without a database are those from before there was one per database', () => {
    assert.deepEqual(pico(null), [
        ['P (Population/Problem)', 'handover OR "Patient Handoff"[Mesh] OR handoff OR "patient transfer"'],
        ['I (Intervention)', 'SBAR OR ISBAR OR SBAR-R OR ISBARR OR ISOBAR'],
        ['C (Comparison/Control)', ''],
        ['O (Outcome)', 'teamwork OR "inter-professional communication" OR ("communication"[Mesh] OR communication'
            + ' OR ("Interdisciplinary Communication"[Mesh] AND ("Patient Safety"[Mesh] OR "patient safety"'
            + ' OR "safety culture")))'],
    ]);
    for (const id of ['psycovid', 'psycebsco', 'wos', 'ichushi']) {
        // No heading is confirmed (or there are none): nothing is presented as one
        assert.equal(multiline(id)[0][0], 'Population: title words');
        assert.doesNotMatch([...pico(id), ...multiline(id)].map(([, query]) => query).join('\n'), /\/TH|exp |DE "/);
    }
    assert.deepEqual(multiline(null).slice(0, 7), [
        ['Population: MeSH terms', '"Patient Handoff"[Mesh]'],
        ['Population: free text', 'handover OR handoff OR "patient transfer"'],
        ['Population', '#1 OR #2'],
        ['Intervention', 'SBAR OR ISBAR OR SBAR-R OR ISBARR OR ISOBAR'],
        ['Outcome: MeSH terms', '"Communication"[Mesh] OR "Interdisciplinary Communication"[Mesh] OR "Patient Safety"[Mesh]'],
        ['Outcome: free text', 'teamwork OR communication OR "patient safety" OR "safety culture"'],
        ['Outcome', '#5 OR #6'],
    ]);
});
