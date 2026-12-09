// Unit tests for the parser (site/scripts/core/), without a browser: npm run unit-test
//
// The core scripts are classic scripts with one global each; they are loaded here as the EDITOR loads them.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
for (const file of ['core/tokenizer.js', 'core/parser.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../site/scripts', file), 'utf8'), context, {filename: file});
}
const {MedsyntaxTokenizer, MedsyntaxParser} = vm.runInContext('({MedsyntaxTokenizer, MedsyntaxParser})', context);
const {parse, treeText, findNodes} = MedsyntaxParser;

// A short form of a tree: [type, text] for a leaf, [type, ...children] for a container; operators as [type, OPERATOR]
function shape(node) {
    if (node.children) {
        return [node.type, ...node.children.map(shape)];
    }
    if (node.operator) {
        return [node.type, node.operator];
    }
    return [node.type, node.text];
}
const shapeOf = (query) => shape(parse(query)).slice(1);
// JSON round trip: objects made in the vm context are not deepStrictEqual to those made here
const plain = (value) => JSON.parse(JSON.stringify(value));

test('tokenize: operators keep their spaces', () => {
    assert.deepEqual(plain(MedsyntaxTokenizer.tokenize('heart AND lung')), [
        {type: 'text', text: 'heart'},
        {type: 'operator', operator: 'AND', text: ' AND '},
        {type: 'text', text: 'lung'},
    ]);
});

test('tokenize: a quote holds its own tokens', () => {
    const [quote] = plain(MedsyntaxTokenizer.tokenize('"a [b] c"'));
    assert.equal(quote.type, 'quote');
    assert.deepEqual(quote.children.map((token) => token.text), ['"a ', '[', 'b', ']', ' c"']);
});

test('tokenize: an operator shares no space with the one before it', () => {
    // ' AND ' takes the space before OR, so OR is no operator (a known bug: no warning)
    const types = plain(MedsyntaxTokenizer.tokenize('heart AND OR lung')).map((token) => token.type);
    assert.deepEqual(types, ['text', 'operator', 'text']);
});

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
        assert.deepEqual(plain(shapeOf(query)), expected);
        assert.equal(treeText(parse(query)), query);
    });
}

test('parse: the tree holds the whole query text', () => {
    const query = fs.readFileSync(path.join(__dirname, '../playwright/fixtures/embase-query.json'), 'utf8');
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
    assert.deepEqual(plain('"a" b \'c\\\'d\''.match(MedsyntaxTokenizer.quotedTermRe)), ['"a"', "'c\\'d'"]);
});
