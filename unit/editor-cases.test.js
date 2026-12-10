// Unit tests for the steps of a check in the EDITOR (clean-up, parser, rules) with the queries in cases/editor.json,
// without a browser: npm run unit-test. playwright/logic-in-browsers.spec.ts runs the same cases in every browser.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {MedsyntaxCleanQuery} from '../site/scripts/core/clean-query.js';
import {MedsyntaxParser} from '../site/scripts/core/parser.js';
import {MedsyntaxRules} from '../site/scripts/core/rules/index.js';
import {editorResult, expectedEditorResult, expectedPart} from './cases/results.js';

const cases = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'cases/editor.json'), 'utf8'));

for (const one of cases) {
    test(`EDITOR: ${one.name}: ${JSON.stringify(one.query)}`, () => {
        const expected = expectedEditorResult(one);
        const result = editorResult({MedsyntaxCleanQuery, MedsyntaxParser, MedsyntaxRules}, one);
        assert.deepEqual(expectedPart(result, expected), expected);
    });
}
