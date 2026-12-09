// Unit tests for the rule list (site/scripts/core/rules/), without a browser: npm run unit-test
//
// The rules are classic scripts with one global each; they are loaded here as the EDITOR loads them.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
for (const file of ['core/tokenizer.js', 'core/parser.js', 'core/rules/quotes.js', 'core/rules/brackets.js',
    'core/rules/double-operator.js', 'core/rules/ambiguous-operators.js', 'core/rules/database-syntax.js',
    'core/rules/index.js', 'databases.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../site/scripts', file), 'utf8'), context, {filename: file});
}
const {MedsyntaxParser, MedsyntaxRules} = vm.runInContext('({MedsyntaxParser, MedsyntaxRules})', context);
const {treeText} = MedsyntaxParser;

// JSON round trip: objects made in the vm context are not deepStrictEqual to those made here
const plain = (value) => JSON.parse(JSON.stringify(value));
// The findings of the syntax rules, as plain objects (the parts of the tree too)
const findingsOf = (text) => plain(MedsyntaxRules.check({text, tree: MedsyntaxParser.parse(text)}));
// [rule, key] of each finding
const keysOf = (text) => findingsOf(text).map((finding) => [finding.rule, finding.key]);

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
    assert.deepEqual(findings.map((finding) => finding.nodes.map(treeText)), [[' AND AND '], [' OR OR ']]);
});

test('ambiguous operators: AND and OR at the same level', () => {
    const [finding] = findingsOf('a AND b OR c');
    assert.equal(finding.key, 'ambiguous-and');
    assert.deepEqual(finding.and.map(treeText), [' AND ']);
    assert.deepEqual(finding.or.map(treeText), [' OR ']);
    // in brackets they are clear
    assert.deepEqual(keysOf('a AND (b OR c)'), []);
    // inside one group only that group's operators
    const [inGroup] = findingsOf('x AND (a AND b OR c OR d)');
    assert.equal(inGroup.and.length, 1);
    assert.equal(inGroup.or.length, 2);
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
    assert.deepEqual(plain(MedsyntaxRules.structureFindings('a AND AND b OR c')), []);
    assert.deepEqual(plain(MedsyntaxRules.structureFindings('"a (b')).map((finding) => finding.rule),
        ['quotes', 'round-brackets']);
});

test('database rules: only with kind database, and only with a database', () => {
    const query = 'heart:ti,ab';
    assert.deepEqual(keysOf(query), []);
    assert.deepEqual(plain(MedsyntaxRules.check({text: query, database: null}, 'database')), []);
    const findings = MedsyntaxRules.check({text: query, database: 'pubmed', references: []}, 'database');
    assert.ok(findings.length > 0);
    findings.forEach((finding) => {
        assert.equal(finding.rule, 'database-syntax');
        assert.equal(typeof finding.key, 'string');
    });
});
