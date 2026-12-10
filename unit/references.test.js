// Unit tests for references between items (site/scripts/references.js) with the queries in cases/references.json,
// without a browser: npm run unit-test. playwright/logic-in-browsers.spec.ts runs the same cases in every browser.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {MedsyntaxDatabases} from '../site/scripts/databases.js';
import * as references from '../site/scripts/references.js';
import {expectedPart, expectedReferencesResult, referencesResult} from './cases/results.js';

const cases = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'cases/references.json'), 'utf8'));

for (const one of cases) {
    test(`references: ${one.name}`, () => {
        const expected = expectedReferencesResult(one);
        const result = referencesResult({MedsyntaxDatabases, ...references}, one);
        assert.deepEqual(expectedPart(result, expected), expected);
    });
}
