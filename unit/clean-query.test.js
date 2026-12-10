// Unit tests for the clean-up of a query (site/scripts/core/clean-query.js), without a browser: npm run unit-test

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
const file = 'core/clean-query.js';
vm.runInContext(fs.readFileSync(path.join(__dirname, '../site/scripts', file), 'utf8'), context, {filename: file});
const {clean} = vm.runInContext('MedsyntaxCleanQuery', context);

test('a clean query stays the same', () => {
    const query = '(heart[tiab] OR "heart failure"[mh]) AND \'lung\'';
    assert.deepEqual({...clean(query)}, {text: query, replacedDoubleQuotes: false, replacedSingleQuotes: false});
    assert.equal(clean('').text, '');
});

test('line breaks, tabs and special spaces become regular spaces', () => {
    for (const space of ['\n', '\r', '\u2028', '\u2029', '\t', '\u00A0', '\u2007', '\u202F']) {
        assert.equal(clean('heart' + space + 'AND lung').text, 'heart AND lung');
    }
    assert.equal(clean('heart\r\nlung').text, 'heart  lung');
});

test('several spaces become one only with collapseSpaces', () => {
    assert.equal(clean('heart   lung').text, 'heart   lung');
    assert.equal(clean('heart   lung', {collapseSpaces: true}).text, 'heart lung');
    assert.equal(clean('heart \r\n lung', {collapseSpaces: true}).text, 'heart lung');
});

test('curly and look-alike quotes are replaced, and reported per kind', () => {
    for (const quote of '“”″‶') {
        assert.deepEqual({...clean(quote + 'a"')},
            {text: '"a"', replacedDoubleQuotes: true, replacedSingleQuotes: false});
    }
    for (const quote of '‘’′‵') {
        assert.deepEqual({...clean(quote + 'a\'')},
            {text: '\'a\'', replacedDoubleQuotes: false, replacedSingleQuotes: true});
    }
    assert.deepEqual({...clean('“a” ‘b’')},
        {text: '"a" \'b\'', replacedDoubleQuotes: true, replacedSingleQuotes: true});
});

test('operators get a space next to a bracket, in upper case', () => {
    assert.equal(clean('(a)and(b)or(c)Not(d)').text, '(a) AND (b) OR (c) NOT (d)');
});
