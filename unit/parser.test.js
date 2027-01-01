// Unit tests for the parser (site/scripts/core/), without a browser: npm run unit-test

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {MedsyntaxParser} from '../site/scripts/core/parser.js';
import {MedsyntaxTokenizer} from '../site/scripts/core/tokenizer.js';
import {MedsyntaxDatabases} from '../site/scripts/databases.js';
const {parse, treeText, findNodes} = MedsyntaxParser;

/** @import {Node} from '../site/scripts/core/parser.js' */

/**
 * A short form of a tree: [type, text] for a leaf, [type, ...children] for a container; operators as [type, OPERATOR]
 * @param {Node} node
 * @returns {unknown[]}
 */
function shape(node) {
    if (node.children) {
        return [node.type, ...node.children.map(shape)];
    }
    if (node.operator) {
        return [node.type, node.operator];
    }
    return [node.type, node.text];
}
const shapeOf = (/** @type {string} */ query) => shape(parse(query)).slice(1);

test('tokenize: operators keep their spaces', () => {
    assert.deepEqual(MedsyntaxTokenizer.tokenize('heart AND lung'), [
        {type: 'text', text: 'heart'},
        {type: 'operator', operator: 'AND', text: ' AND '},
        {type: 'text', text: 'lung'},
    ]);
});

test('tokenize: a quote holds its own tokens', () => {
    const [quote] = MedsyntaxTokenizer.tokenize('"a [b] c"');
    assert.equal(quote.type, 'quote');
    assert.deepEqual(quote.children?.map((token) => token.text), ['"a ', '[', 'b', ']', ' c"']);
});

test('tokenize: an operator shares no space with the one before it', () => {
    // ' AND ' takes the space before OR, so OR is no operator (rules/misplaced-operator.js still finds it)
    const types = MedsyntaxTokenizer.tokenize('heart AND OR lung').map((token) => token.type);
    assert.deepEqual(types, ['text', 'operator', 'text']);
});

/** @type {[string, string, unknown[]][]} */
const cases = [
    ['a single word', 'heart', [['term', 'heart']]],
    ['words and numbers', 'covid 2019', [['term', 'covid 2019']]],
    ['operators in any case', 'heart and lung not kidney',
        [['term', 'heart'], ['operator', 'AND'], ['term', 'lung'], ['operator', 'NOT'], ['term', 'kidney']]],
    ['an operator twice', 'heart AND AND lung', [['term', 'heart'], ['double-operator', 'AND'], ['term', 'lung']]],
    ['a quoted phrase', '"heart attack"', [['quote', ['text', '"heart attack"']]]],
    ['an operator inside quotes is text', '"heart AND lung"', [['quote', ['text', '"heart AND lung"']]]],
    ['an Emtree term', "'aged'/exp", [['quote', ['text', "'aged'"]], ['field', '/exp']]],
    ['Embase field codes', 'heart:ti,ab', [['term', 'heart'], ['field', ':ti'], ['field', ',ab']]],
    ['Ovid field codes and the full stop after them', 'heart.ti,ab.',
        [['term', 'heart'], ['field', '.ti'], ['field', ',ab'], ['field', '.']]],
    ['a proximity operator', 'heart NEAR/3 lung', [['term', 'heart'], ['proximity', ' NEAR/3'], ['term', ' lung']]],
    ['a field tag', 'heart[tiab]', [['term', 'heart'], ['square-group', ['text', '[tiab]']]]],
    ['a group', '(heart OR lung) AND liver', [
        ['group', ['term', 'heart'], ['operator', 'OR'], ['term', 'lung']],
        ['operator', 'AND'], ['term', 'liver']]],
    ['nested groups', '((a OR b))', [['group', ['group', ['term', 'a'], ['operator', 'OR'], ['term', 'b']]]]],
    ['an empty group', '(  ) AND heart', [['group', ['text', '  ']], ['operator', 'AND'], ['term', 'heart']]],
    ['spaces between groups are no term', '(a) (b)', [['group', ['term', 'a']], ['text', ' '], ['group', ['term', 'b']]]],
    ['an unpaired (', '(heart', [['unpaired-bracket', '('], ['term', 'heart']]],
    ['an unpaired ]', 'heart]', [['term', 'heart'], ['unpaired-bracket', ']']]],
    ['brackets inside quotes are text', '"smile :)" AND heart',
        [['quote', ['text', '"smile :)"']], ['operator', 'AND'], ['term', 'heart']]],
    ['a pair that crosses another is no pair', '([)]', [
        ['unpaired-bracket', '('], ['square-group', ['text', '['], ['unpaired-bracket', ')'], ['text', ']']]]],
    ['an apostrophe on its own is text', "Crohn's disease", [['term', "Crohn's disease"]]],
    ['a reference', '#1 AND #2', [['term', '#1'], ['operator', 'AND'], ['term', '#2']]],
];

for (const [name, query, expected] of cases) {
    test(`parse: ${name}: ${JSON.stringify(query)}`, () => {
        assert.deepEqual(shapeOf(query), expected);
        assert.equal(treeText(parse(query)), query);
    });
}

test('parse: the operators of a database are operators only there', () => {
    const query = 'a adj3 b N3 c NEAR d SAME e AND NOT f /freq=3';
    // Without a database: as before there were any (an operator needs a space of its own on both sides).
    const plain = [['term', 'a adj3 b N3 c NEAR d SAME e'], ['operator', 'AND'], ['term', 'NOT f '], ['field', '/freq'],
        ['term', '=3']];
    assert.deepEqual(parse(query, null), parse(query));
    assert.deepEqual(parse(query).children.map(({type, operator, text}) => [type, operator ?? text]), plain);
    for (const {id} of MedsyntaxDatabases.databases) {
        assert.equal(treeText(parse(query, MedsyntaxDatabases.operators(id))), query, id);
    }
    assert.deepEqual(parse('a AND NOT b', MedsyntaxDatabases.operators('scopus')).children,
        [{type: 'term', text: 'a'}, {type: 'operator', operator: 'AND NOT', text: ' AND NOT '}, {type: 'term', text: 'b'}]);
});

// Which spaces are an AND: cases/databases.json, for Ichushi-Web.
test('parse: an AND that is only a space is marked, and keeps its text', () => {
    const operators = MedsyntaxDatabases.operators('ichushi');
    assert.deepEqual(parse('a  b * c', operators).children, [{type: 'term', text: 'a'},
        {type: 'operator', operator: 'AND', implicit: true, text: '  '}, {type: 'term', text: 'b'},
        {type: 'operator', operator: 'AND', text: ' * '}, {type: 'term', text: 'c'}]);
    assert.equal(treeText(parse(' a  (b c) "d e" * f ', operators)), ' a  (b c) "d e" * f ');
    assert.deepEqual(parse('a b * c').children, [{type: 'term', text: 'a b * c'}]);
});

test('parse: the tree holds the whole query text', () => {
    const query = fs.readFileSync(path.join(import.meta.dirname, '../playwright/fixtures/embase-query.json'), 'utf8');
    const embase = JSON.parse(query).query;
    assert.equal(treeText(parse(embase)), embase);
    for (const odd of ['', ' ', '"', "'", '((', ']]', '"a [b" c]', 'AND', ' AND ', 'a___b', '<b>x</b> & y']) {
        assert.equal(treeText(parse(odd)), odd, JSON.stringify(odd));
    }
});

test('findNodes: finds parts at every depth', () => {
    const tree = parse('(a AND (b AND c)) OR d');
    assert.equal(findNodes(tree, (node) => node.type === 'operator' && node.operator === 'AND').length, 2);
    assert.equal(findNodes(tree, (node) => node.type === 'group').length, 2);
});

test('quotedTermRe: finds quoted parts, with escaped quotes', () => {
    assert.deepEqual('"a" b \'c\\\'d\''.match(MedsyntaxTokenizer.quotedTermRe), ['"a"', "'c\\'d'"]);
});
