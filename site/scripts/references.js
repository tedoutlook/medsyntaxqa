// References from one item to another in a query: #3 is the query of item 3. Used by the WORKSPACE and by its
// items (the EDITOR with ?ws=<id>). No DOM.
//
// A reference is a word of its own, outside quotes. A missing one has a question mark: #3? was item 3 until it was
// removed (Undo makes it #3 again), #? was removed before that.
//
// prefix: how the chosen database writes a reference (MedsyntaxDatabases.referencePrefix): '#' (#3), '' (Ovid: 3)
// or 'S' (EBSCO: S3). #3 is a reference in every database, but where the database writes 3 or S3 it has a problem
// (referenceKey) until it is rewritten: renumbering and a change of database write the database's form.
//
// In Ovid a bare number is a reference only if neither neighbour is a plain word (bareNumberFits): 1 OR 2,
// (1 AND diabetes), limit 3 to english; not type 2 diabetes. A comma or semicolon right after a reference makes it
// none, in every database: no database combines lines with #1, #2 (referencesBeforeComma gives a hint).

/**
 * A reference found in a query: key '3', '3?' or '?', marker '#', 'S' or ''; from start to end is its text with its
 * marker.
 * @typedef {{key: string, marker: string, start: number, end: number}} FoundReference
 */
/**
 * What resolveQueries makes of one query.
 * @typedef {object} ResolvedQuery
 * @property {Record<string, string>} references Its own references: {key: problem or ''}.
 * @property {string} full The query with the full queries of its references in it ('' if there is a problem).
 * @property {string} problem Why it can't be used, or ''.
 */

const maximumFullQueryLength = 1000000;

// a quoted part as in core/tokenizer.js (quotedTermRe), or what is before a reference and the reference; with beforeComma,
// a reference with a comma or semicolon right after it
/** @type {Record<string, RegExp>} */
const referenceOrQuotesRes = {};

/**
 * @param {string} prefix
 * @param {boolean} [beforeComma]
 * @returns {RegExp}
 */
function referenceOrQuotesRe(prefix, beforeComma = false) {
    const cacheKey = prefix + (beforeComma ? ',' : '');
    if (!referenceOrQuotesRes[cacheKey]) {
        const marker = prefix === '#' ? '#' : prefix === '' ? '#?' : '(?:#|' + prefix + ')';
        referenceOrQuotesRes[cacheKey] = new RegExp('(["\'])(?:(?=(\\\\?))\\2.)*?\\1|(^|[\\s()])(' + marker
            + ')([1-9][0-9]{0,5}\\??|\\?)' + (beforeComma ? '(?=[,;])' : '(?=$|[\\s()])'), 'g');
    }
    return referenceOrQuotesRes[cacheKey];
}

// Ovid's operators, around a bare number that is a reference (adj3, limit 3 to english)
const operatorBeforeNumberRe = /^(and|or|not|adj[0-9]*|limit)$/i;
const operatorAfterNumberRe = /^(and|or|not|adj[0-9]*|to)$/i;

// A bare number from start to end is a reference in Ovid: on each side the start or end of the text, a bracket or
// an operator, not a plain word. Without the side after it for one before a comma, which already makes it none.
/**
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {boolean} [checkAfter]
 */
function bareNumberFits(text, start, end, checkAfter = true) {
    const before = text.slice(0, start).trimEnd();
    const after = text.slice(end).trimStart();
    // Not empty and not ending (or starting) with a bracket, so it has such a word.
    const fitsBefore = before === '' || /[()]$/.test(before)
        || operatorBeforeNumberRe.test(/** @type {RegExpMatchArray} */ (before.match(/[^\s()]+$/))[0]);
    const fitsAfter = !checkAfter || after === '' || /^[()]/.test(after)
        || operatorAfterNumberRe.test(/** @type {RegExpMatchArray} */ (after.match(/^[^\s()]+/))[0]);
    return fitsBefore && fitsAfter;
}

// [{key, marker, start, end}] with key '3', '3?' or '?' and marker '#', 'S' or ''; from start to end is the text
// with its marker
/**
 * The references in a text.
 * @param {string} text
 * @param {string} [prefix]
 * @param {boolean} [beforeComma] Only those with a comma or semicolon right after them.
 * @returns {FoundReference[]}
 */
export function findReferences(text, prefix = '#', beforeComma = false) {
    return [...text.matchAll(referenceOrQuotesRe(prefix, beforeComma))]
        .filter((match) => match[5] !== undefined)
        .map((match) => {
            const start = match.index + match[3].length;
            return {key: match[5], marker: match[4], start, end: start + match[4].length + match[5].length};
        })
        .filter(({marker, start, end}) => marker !== '' || bareNumberFits(text, start, end, !beforeComma));
}

/**
 * What would be references but for the comma or semicolon after them, with it: ['#1,', '2;'].
 * @param {string} text
 * @param {string} [prefix]
 * @returns {string[]}
 */
export function referencesBeforeComma(text, prefix = '#') {
    return findReferences(text, prefix, true).map(({start, end}) => text.slice(start, end + 1));
}

// The key under which resolveQueries reports a reference: '#3' for a #3 in a database that writes 3 or S3, because
// it has a problem that 3 itself doesn't have.
/**
 * The key under which resolveQueries reports a reference.
 * @param {{key: string, marker: string}} reference
 * @param {string} prefix
 * @returns {string}
 */
export function referenceKey({key, marker}, prefix) {
    return marker === '#' && prefix !== '#' ? '#' + key : key;
}

/**
 * How a reported key is written in a message: #3, 3 or S3.
 * @param {string} key
 * @param {string} prefix
 * @returns {string}
 */
export function referenceText(key, prefix) {
    return key.startsWith('#') ? key : prefix + key;
}

/**
 * The new key of a reference. mapping: {'3': '2', '5': '5?', '5?': '5'}; '*?' is for every missing one.
 * @param {string} key
 * @param {Record<string, string>} mapping
 * @returns {string}
 */
export function renumberedKey(key, mapping) {
    if (Object.hasOwn(mapping, key)) {
        return mapping[key];
    }
    return key.endsWith('?') && Object.hasOwn(mapping, '*?') ? mapping['*?'] : key;
}

// All references at once, so #1 to #2 and #2 to #1 don't run into each other. positions are places in the text,
// such as the cursor; the result has their new places. The references are found with prefix and written with
// newPrefix, so #3 becomes 3 in Ovid.
/**
 * The text with its references renumbered, and the new places of positions.
 * @param {string} text
 * @param {Record<string, string>} mapping As for renumberedKey.
 * @param {number[]} [positions]
 * @param {string} [prefix]
 * @param {string} [newPrefix]
 * @returns {{text: string, positions: number[]}}
 */
export function renumberText(text, mapping, positions = [], prefix = '#', newPrefix = prefix) {
    let result = '';
    let done = 0;
    const newPositions = [...positions];
    findReferences(text, prefix).forEach(({key, start, end}) => {
        // #1 between words stays #1 in Ovid, a reference with a problem, so it doesn't silently stop being one.
        const marker = newPrefix === '' && !bareNumberFits(text, start, end) ? '#' : newPrefix;
        const newReference = marker + renumberedKey(key, mapping);
        result += text.slice(done, start);
        const newStart = result.length;
        result += newReference;
        done = end;
        positions.forEach((position, index) => {
            if (position >= end) {
                newPositions[index] = position + result.length - end;
            } else if (position > start) {
                newPositions[index] = newStart + Math.min(position - start, newReference.length);
            }
        });
    });
    return {text: result + text.slice(done), positions: newPositions};
}

// As the rules that turn scope editing off (breaksStructure in core/rules/; the WORKSPACE does not load them)
/** @param {string} query */
function hasUnbalancedSyntax(query) {
    // Brackets inside quotes are text.
    const brackets = query.replace(/(["'])(?:(?=(\\?))\2.)*?\1/g, (quoted) => ' '.repeat(quoted.length));
    /** @type {(text: string, character: string) => number} */
    const count = (text, character) => text.split(character).length - 1;
    // Every closing bracket closes the last open one, of its own kind (as MedsyntaxBracketRules.orderProblems in core/rules/brackets.js).
    /** @type {string[]} */
    const open = [];
    const wrongOrder = [...brackets].some((character) => {
        if (character === '(' || character === '[') {
            open.push(character);
        }
        return (character === ')' || character === ']') && open.pop() !== (character === ')' ? '(' : '[');
    });
    return count(query, '"') % 2 !== 0 || count(query, '\'') % 2 !== 0 || count(brackets, '(') !== count(brackets, ')')
        || count(brackets, '[') !== count(brackets, ']') || wrongOrder;
}

// In brackets, unless one pair is around all of it already
/**
 * @param {string} query
 * @returns {string}
 */
function inBrackets(query) {
    const withoutQuotes = query.replace(/(["'])(?:(?=(\\?))\2.)*?\1/g, (quoted) => '_'.repeat(quoted.length));
    let depth = 0;
    for (let index = 0; index < withoutQuotes.length; index++) {
        depth += /** @type {Record<string, number>} */ ({'(': 1, ')': -1})[withoutQuotes[index]] || 0;
        if (depth === 0) {
            return index > 0 && index === withoutQuotes.length - 1 ? query : '(' + query + ')';
        }
    }
    return '(' + query + ')';
}

// For each query, in order: {references, full, problem}
//  - references: {key: problem or ''} of its own references
//  - full: the query with the full queries of its references in it ('' if there is a problem)
//  - problem: why it can't be used, or ''
/**
 * Each query with its references resolved (see above).
 * @param {string[]} queries
 * @param {string} [prefix]
 * @returns {ResolvedQuery[]}
 */
export function resolveQueries(queries, prefix = '#') {
    const own = queries.map((query) => [...new Set(findReferences(query, prefix).map((found) => referenceKey(found, prefix)))]);
    // #3 in Ovid (a problem) leads nowhere.
    const targets = own.map((keys) => keys.map((key) => key.endsWith('?') || key.startsWith('#') ? -1 : Number(key) - 1)
        .filter((target) => target >= 0 && target < queries.length));

    // What each query leads to, through others too
    const reached = targets.map((first) => {
        /** @type {Set<number>} */
        const found = new Set();
        const toVisit = [...first];
        while (toVisit.length) {
            const target = /** @type {number} */ (toVisit.pop());
            if (!found.has(target)) {
                found.add(target);
                toVisit.push(...targets[target]);
            }
        }
        return found;
    });
    /** @param {number} index */
    const isInCircle = (index) => reached[index].has(index);

    /** @type {ResolvedQuery[]} */
    const results = [];
    // Its targets come first. Not those that lead back to it (a circle), so this always ends.
    /** @param {number} start */
    const resolve = (start) => {
        const toDo = [start];
        while (toDo.length) {
            const index = toDo[toDo.length - 1];
            const waitingFor = results[index] ? []
                : targets[index].filter((target) => !results[target] && !reached[target].has(index));
            if (waitingFor.length) {
                toDo.push(...waitingFor);
            } else {
                toDo.pop();
                results[index] = results[index] || resolveOne(index);
            }
        }
    };
    /**
     * @param {number} index
     * @returns {ResolvedQuery}
     */
    const resolveOne = (index) => {
        /** @type {Record<string, string>} */
        const references = {};
        own[index].forEach((key) => {
            references[key] = referenceProblem(index, key);
        });
        const result = {references, full: '', problem: ''};
        if (queries[index].trim() === '') {
            result.problem = 'has no query';
        } else if (hasUnbalancedSyntax(queries[index])) {
            result.problem = 'has unbalanced brackets or quotes';
        } else if (isInCircle(index)) {
            result.problem = 'refers to itself';
        } else if (own[index].some((key) => references[key])) {
            result.problem = 'has a reference with a problem';
        } else {
            result.full = fullQuery(queries[index]);
            result.problem = result.full ? '' : 'is too long with its references';
        }
        return result;
    };
    /**
     * @param {number} index
     * @param {string} key
     * @returns {string}
     */
    const referenceProblem = (index, key) => {
        const target = Number(key) - 1;
        if (key.startsWith('#')) {
            return (prefix === '' ? 'Ovid' : 'EBSCO') + ' writes a reference as ' + prefix + key.slice(1);
        }
        if (key.endsWith('?')) {
            return 'this query was removed';
        }
        if (target >= queries.length) {
            return 'there is no query ' + key;
        }
        if (reached[target].has(index)) {
            return 'it refers back to this query';
        }
        return results[target].problem && 'query ' + key + ' ' + results[target].problem;
    };
    /**
     * '' if it is too long
     * @param {string} query
     * @returns {string}
     */
    const fullQuery = (query) => {
        const found = findReferences(query, prefix);
        const length = found.reduce((sum, {key}) => sum + results[Number(key) - 1].full.length + 2, query.length);
        if (length > maximumFullQueryLength) {
            return '';
        }
        let result = '';
        let done = 0;
        found.forEach(({key, start, end}) => {
            result += query.slice(done, start) + inBrackets(results[Number(key) - 1].full);
            done = end;
        });
        return (result + query.slice(done)).trim();
    };

    queries.forEach((query, index) => resolve(index));
    return results;
}
