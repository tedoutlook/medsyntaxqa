// Unit tests for the clean-up of a query (site/scripts/core/clean-query.js), without a browser: npm run unit-test

import assert from 'node:assert/strict';
import test from 'node:test';
import {MedsyntaxCleanQuery} from '../site/scripts/core/clean-query.js';

const {clean} = MedsyntaxCleanQuery;

test('a clean query stays the same', () => {
    const query = '(heart[tiab] OR "heart failure"[mh]) AND \'lung\'';
    assert.deepEqual(clean(query), {text: query, replacedDoubleQuotes: false, replacedSingleQuotes: false});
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
        assert.deepEqual(clean(quote + 'a"'),
            {text: '"a"', replacedDoubleQuotes: true, replacedSingleQuotes: false});
    }
    for (const quote of '‘’′‵') {
        assert.deepEqual(clean(quote + 'a\''),
            {text: '\'a\'', replacedDoubleQuotes: false, replacedSingleQuotes: true});
    }
    assert.deepEqual(clean('“a” ‘b’'),
        {text: '"a" \'b\'', replacedDoubleQuotes: true, replacedSingleQuotes: true});
});

test('operators get a space next to a bracket, in upper case', () => {
    assert.equal(clean('(a)and(b)or(c)Not(d)').text, '(a) AND (b) OR (c) NOT (d)');
});

// What becomes half-width and what stays: cases/databases.json, for Ichushi-Web.
test('full-width syntax becomes half-width only with halfWidth, for its codes', () => {
    const halfWidth = {tags: new Set(['TH']), limits: new Set(['PT'])};
    const query = '（糖尿病／ＴＨ　ｏｒ　看護／TH）　ＰＴ＝総説';
    assert.equal(clean(query, {collapseSpaces: true}).text, query);
    assert.equal(clean(query, {halfWidth: null}).text, query);
    assert.deepEqual(clean(query, {halfWidth}),
        {text: '(糖尿病/TH or 看護/TH) PT=総説', replacedDoubleQuotes: false, replacedSingleQuotes: false});
    // The spaces it makes are collapsed too
    assert.equal(clean('糖尿病　　看護', {halfWidth, collapseSpaces: true}).text, '糖尿病 看護');
});
