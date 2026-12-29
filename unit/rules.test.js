// Unit tests for the rule list (site/scripts/core/rules/), without a browser: npm run unit-test

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxParser} from '../site/scripts/core/parser.js';
import {MedsyntaxRules} from '../site/scripts/core/rules/index.js';
import {MedsyntaxDatabases} from '../site/scripts/databases.js';
const {treeText} = MedsyntaxParser;

// The findings of the syntax rules, as plain objects (the parts of the tree too)
const findingsOf = (/** @type {string} */ text) => MedsyntaxRules.check({text, tree: MedsyntaxParser.parse(text)});
// [rule, key] of each finding
const keysOf = (/** @type {string} */ text) => findingsOf(text).map((finding) => [finding.rule, finding.key]);

test('every rule has the interface of index.js', () => {
    const ids = MedsyntaxRules.rules.map((rule) => rule.id);
    assert.equal(new Set(ids).size, ids.length, 'ids are unique');
    MedsyntaxRules.rules.forEach((rule) => {
        assert.equal(typeof rule.id, 'string');
        assert.ok(['syntax', 'database'].includes(rule.kind), rule.id);
        assert.equal(typeof rule.check, 'function', rule.id);
    });
});

test('a correct query has no findings', () => {
    assert.deepEqual(keysOf('(heart[tiab] OR "heart failure"[mh]) AND lung'), []);
    assert.deepEqual(keysOf(''), []);
});

test('quotes: an odd number of double or single quotes', () => {
    assert.deepEqual((findingsOf('"heart failure')), [{rule: 'quotes', key: 'quotes', quote: '"'}]);
    assert.deepEqual((findingsOf('heart\'s')), [{rule: 'quotes', key: 'quotes', quote: '\''}]);
    assert.deepEqual(keysOf('"a" \'b\''), []);
    assert.deepEqual(findingsOf('"a \'b').map((finding) => finding.quote), ['"', '\'']);
});

test('brackets: too many of one side', () => {
    assert.deepEqual(keysOf('(heart'), [['round-brackets', 'bracket-open']]);
    assert.deepEqual(keysOf('heart)'), [['round-brackets', 'bracket-close']]);
    assert.deepEqual(keysOf('heart[tiab'), [['square-brackets', 'square-bracket-open']]);
    assert.deepEqual(keysOf('heart tiab]'), [['square-brackets', 'square-bracket-close']]);
});

test('brackets: inside quotes they are text', () => {
    assert.deepEqual(keysOf('"heart (failure" AND lung'), []);
    assert.deepEqual(keysOf('"[" AND (lung'), [['round-brackets', 'bracket-open']]);
});

test('brackets: the wrong order gives both warnings of that kind, only when the numbers match', () => {
    assert.deepEqual((findingsOf(')heart(')), [
        {rule: 'round-brackets', key: 'bracket-close', order: true},
        {rule: 'round-brackets', key: 'bracket-open', order: true},
    ]);
    assert.deepEqual(keysOf('))heart('), [['round-brackets', 'bracket-close']]);
    // interleaved: both kinds
    assert.deepEqual(keysOf('([a)]'), [
        ['round-brackets', 'bracket-close'], ['round-brackets', 'bracket-open'],
        ['square-brackets', 'square-bracket-close'], ['square-brackets', 'square-bracket-open'],
    ]);
});

test('double operators: AND AND and OR OR, with their parts of the tree', () => {
    const findings = findingsOf('a AND AND b OR OR c');
    assert.deepEqual(findings.map((finding) => finding.key), ['double-and', 'double-or']);
    assert.deepEqual(findings.map((finding) => (finding.nodes ?? []).map(treeText)), [[' AND AND '], [' OR OR ']]);
});

test('misplaced operators: atEnd only if the last word of the query is the only one', () => {
    const atEnd = (/** @type {string} */ text) => findingsOf(text).map((finding) => finding.atEnd);
    for (const text of ['heart AND', 'heart AND ', 'heart AND  ', 'heart AND or', 'or', 'or ', '(a OR b) NOT']) {
        assert.deepEqual(atEnd(text), [true], text);
    }
    assert.deepEqual(keysOf('heart AND'), [['misplaced-operator', 'misplaced-operator']]);
    for (const text of ['AND heart', 'AND heart OR', 'heart AND OR lung', '(heart OR)']) {
        assert.deepEqual(atEnd(text), [false], text);
    }
});

test('misplaced operators: not checked when the brackets or quotes are wrong', () => {
    assert.deepEqual(keysOf('heart AND ('), [['round-brackets', 'bracket-open']]);
    assert.deepEqual(keysOf('(heart OR'), [['round-brackets', 'bracket-open']]);
});

test('ambiguous operators: AND and OR at the same level', () => {
    const [finding] = findingsOf('a AND b OR c');
    assert.equal(finding.key, 'ambiguous-and');
    assert.deepEqual(finding.and?.map(treeText), [' AND ']);
    assert.deepEqual(finding.or?.map(treeText), [' OR ']);
    // in brackets they are clear
    assert.deepEqual(keysOf('a AND (b OR c)'), []);
    // inside one group only that group's operators
    const [inGroup] = findingsOf('x AND (a AND b OR c OR d)');
    assert.equal(inGroup.and?.length, 1);
    assert.equal(inGroup.or?.length, 2);
});

test('ambiguous operators: AND NOT (Scopus) counts as an AND, and is not misplaced', () => {
    const keysOf = (/** @type {string} */ text) => MedsyntaxRules.check(
        {text, tree: MedsyntaxParser.parse(text, MedsyntaxDatabases.operators('scopus'))}).map(({key}) => key);
    assert.deepEqual(keysOf('a OR b AND NOT c'), ['ambiguous-and']);
    assert.deepEqual(keysOf('(a OR b) AND NOT c'), []);
    assert.deepEqual(keysOf('a OR AND NOT c'), ['misplaced-operator']);
});

test('ambiguous operators: not checked when the brackets or quotes are wrong', () => {
    assert.deepEqual(keysOf('(a AND b OR c'), [['round-brackets', 'bracket-open']]);
    assert.deepEqual(keysOf('"a AND b OR c'), [['quotes', 'quotes']]);
    // a double operator does not stop it
    assert.deepEqual(keysOf('a AND AND b AND c OR d'), [['double-operator', 'double-and'],
        ['ambiguous-operators', 'ambiguous-and']]);
});

test('structureIsBroken: only the findings of quotes and brackets', () => {
    assert.equal(MedsyntaxRules.structureIsBroken(findingsOf('a AND AND b OR c')), false);
    assert.equal(MedsyntaxRules.structureIsBroken(findingsOf('(a')), true);
    assert.equal(MedsyntaxRules.structureIsBroken(findingsOf('"a')), true);
});

test('structureFindings: the text alone, first wrong thing first', () => {
    assert.deepEqual(MedsyntaxRules.structureFindings('a AND AND b OR c'), []);
    assert.deepEqual(MedsyntaxRules.structureFindings('"a (b').map((finding) => finding.rule),
        ['quotes', 'round-brackets']);
});

test('database rules: only with kind database, and only with a database', () => {
    const query = 'heart:ti,ab';
    assert.deepEqual(keysOf(query), []);
    assert.deepEqual(MedsyntaxRules.check({text: query, database: null}, 'database'), []);
    const findings = MedsyntaxRules.check({text: query, database: 'pubmed', references: []}, 'database');
    assert.ok(findings.length > 0);
    findings.forEach((finding) => {
        assert.equal(finding.rule, 'database-syntax');
        assert.equal(typeof finding.key, 'string');
    });
});
