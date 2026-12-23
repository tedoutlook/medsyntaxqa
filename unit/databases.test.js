// Unit tests for the syntax checks per database (site/scripts/databases.js) with the queries in cases/databases.json,
// without a browser: npm run unit-test. playwright/logic-in-browsers.spec.ts runs the same cases in every browser.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {MedsyntaxCleanQuery} from '../site/scripts/core/clean-query.js';
import {MedsyntaxParser} from '../site/scripts/core/parser.js';
import {MedsyntaxRules} from '../site/scripts/core/rules/index.js';
import {MedsyntaxDatabases} from '../site/scripts/databases.js';
import {findReferences} from '../site/scripts/references.js';
import {databaseResult, expectedDatabaseResult, expectedPart} from './cases/results.js';

/** @import {DatabaseCase} from './cases/results.js' */

/** @type {DatabaseCase[]} */
const cases = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'cases/databases.json'), 'utf8'));

for (const one of cases) {
    test(`${one.label}: ${one.query}`, () => {
        const expected = expectedDatabaseResult(one);
        const result = databaseResult(
            {MedsyntaxCleanQuery, MedsyntaxDatabases, MedsyntaxParser, MedsyntaxRules, findReferences}, one);
        assert.deepEqual(expectedPart(result, expected), expected);
    });
}

test('every database has a case', () => {
    assert.deepEqual([...new Set(cases.map(({database}) => database))].sort(),
        MedsyntaxDatabases.databases.map(({id}) => id).sort());
});
