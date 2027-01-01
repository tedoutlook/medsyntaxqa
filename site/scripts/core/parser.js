// Tokens → syntax tree. No DOM.
//
// The tree (MedsyntaxParser.parse(query, operators); operators: those of the chosen database, see tokenizer.js):
//   {type: 'query', children}       the whole query
//   {type: 'group', children}       a pair of round brackets; the brackets are not among its children
//   {type: 'square-group', children} a pair of square brackets, such as [tiab]; the brackets are in its text
//   {type: 'quote', children}       a quoted part; the quotes are in its text
//   {type: 'term', text}            search words: the text between two other parts
//   {type: 'operator', operator, text}, {type: 'double-operator', operator, text},
//   {type: 'proximity', text}, {type: 'field', text}   as the tokens of the same type (tokenizer.js)
//   {type: 'unpaired-bracket', text} a bracket without a partner
//   {type: 'text', text}            other text: spaces between parts, and text inside quotes or square brackets
// Joined, the texts of the leaves are the query (treeText). The parts and their order are those the regex parser
// before it made, so the visualisation stays the same (ui/render-tree.js).

import {MedsyntaxTokenizer} from './tokenizer.js';

/** @import {OperatorName, Operators, Token} from './tokenizer.js' */

/**
 * A part of the syntax tree: a container or a leaf (the list above).
 * @typedef {Container | Leaf} Node
 */
/**
 * A part with parts in it.
 * @typedef {object} Container
 * @property {'query' | 'group' | 'square-group' | 'quote'} type
 * @property {Node[]} children
 * @property {undefined} [text]
 * @property {undefined} [operator]
 * @property {undefined} [implicit]
 */
/**
 * A part with only text.
 * @typedef {object} Leaf
 * @property {'term' | 'operator' | 'double-operator' | 'proximity' | 'field' | 'unpaired-bracket' | 'text'} type
 * @property {string} text
 * @property {OperatorName} [operator] For 'operator' and 'double-operator'.
 * @property {boolean} [implicit] For 'operator': an AND that is only a space (Ichushi-Web).
 * @property {undefined} [children]
 */

/**
 * A token in flatten's list: a bracket or other token, or where a quote starts or ends.
 * @typedef {{token: Token, quoteStart?: undefined, quoteEnd?: undefined}
 *     | {quoteStart: Token, token?: undefined, quoteEnd?: undefined}
 *     | {quoteEnd: Token, token?: undefined, quoteStart?: undefined}} FlatItem
 */

export const MedsyntaxParser = (() => {
    /** @param {string} text */
    const isOpening = (text) => text === '(' || text === '[';
    /**
     * @param {string} text
     * @returns {'round' | 'square'}
     */
    const kindOf = (text) => (text === '(' || text === ')' ? 'round' : 'square');

    /**
     * The bracket tokens in order, also those inside quotes, with for each quote where it starts and ends.
     * @param {Token[]} tokens
     * @returns {FlatItem[]}
     */
    function flatten(tokens) {
        /** @type {FlatItem[]} */
        const flat = [];
        for (const token of tokens) {
            if (token.type === 'quote') {
                flat.push({quoteStart: token});
                /** @type {Token[]} */ (token.children).forEach((child) => flat.push({token: child}));
                flat.push({quoteEnd: token});
            } else {
                flat.push({token});
            }
        }
        return flat;
    }

    // Pairs of brackets (a Map from each bracket token to its partner). Round and square brackets pair on their own,
    // each with the nearest unpaired one before it. A pair that crosses another pair or a quote is no pair.
    /**
     * @param {Token[]} tokens
     * @returns {Map<Token, Token>}
     */
    function pairBrackets(tokens) {
        const flat = flatten(tokens).filter((item) => item.quoteStart || item.quoteEnd || item.token.type === 'bracket');
        /** @type {Map<Token, Token>} */
        const partners = new Map();
        /** @type {{round: Token[], square: Token[]}} */
        const open = {round: [], square: []};
        for (const item of flat) {
            if (item.token) {
                const kind = kindOf(item.token.text);
                if (isOpening(item.token.text)) {
                    open[kind].push(item.token);
                } else if (open[kind].length) {
                    const opening = /** @type {Token} */ (open[kind].pop());
                    partners.set(opening, item.token);
                    partners.set(item.token, opening);
                }
            }
        }
        // Now check the nesting: every pair must close the innermost open one.
        /** @type {Token[]} */
        const nesting = [];
        /** @param {Token} token */
        const unpair = (token) => {
            const partner = /** @type {Token} */ (partners.get(token));
            partners.delete(token);
            partners.delete(partner);
        };
        for (const item of flat) {
            if (item.quoteStart) {
                nesting.push(item.quoteStart);
            } else if (item.quoteEnd) {
                while (nesting[nesting.length - 1] !== item.quoteEnd) {
                    unpair(/** @type {Token} */ (nesting.pop()));
                }
                nesting.pop();
            } else if (partners.has(item.token)) {
                if (isOpening(item.token.text)) {
                    nesting.push(item.token);
                } else if (nesting[nesting.length - 1] === partners.get(item.token)) {
                    nesting.pop();
                } else {
                    const index = nesting.indexOf(/** @type {Token} */ (partners.get(item.token)));
                    if (index >= 0) {
                        nesting.splice(index, 1);
                    }
                    unpair(item.token);
                }
            }
        }
        return partners;
    }

    /**
     * Build the containers. A square group keeps its brackets as text.
     * @param {Token[]} tokens
     * @param {Map<Token, Token>} partners
     * @returns {Container}
     */
    function build(tokens, partners) {
        /** @type {Container} */
        const root = {type: 'query', children: []};
        const stack = [root];
        /** @param {Node} node */
        const add = (node) => stack[stack.length - 1].children.push(node);
        /** @param {Token[]} list */
        const addTokens = (list) => {
            for (const token of list) {
                if (token.type === 'quote') {
                    /** @type {Container} */
                    const quote = {type: 'quote', children: []};
                    add(quote);
                    stack.push(quote);
                    addTokens(/** @type {Token[]} */ (token.children));
                    stack.pop();
                } else if (token.type === 'bracket') {
                    if (!partners.has(token)) {
                        add({type: 'unpaired-bracket', text: token.text});
                    } else if (token.text === '(') {
                        /** @type {Container} */
                        const group = {type: 'group', children: []};
                        add(group);
                        stack.push(group);
                    } else if (token.text === '[') {
                        /** @type {Container} */
                        const group = {type: 'square-group', children: []};
                        add(group);
                        stack.push(group);
                        add({type: 'text', text: '['});
                    } else if (token.text === ']') {
                        add({type: 'text', text: ']'});
                        stack.pop();
                    } else {
                        stack.pop();
                    }
                } else {
                    /** @type {Leaf} */
                    const node = {type: token.type, text: token.text};
                    if (token.operator) {
                        node.operator = token.operator;
                    }
                    if (token.implicit) {
                        node.implicit = true;
                    }
                    add(node);
                }
            }
        };
        addTokens(tokens);
        return root;
    }

    /**
     * Join neighbouring text nodes, everywhere in the tree.
     * @param {Container} container
     */
    function joinTexts(container) {
        /** @type {Node[]} */
        const children = [];
        for (const child of container.children) {
            const last = children[children.length - 1];
            if (child.type === 'text' && last && last.type === 'text') {
                last.text += child.text;
            } else {
                children.push(child);
            }
            if (child.children) {
                joinTexts(child);
            }
        }
        container.children = children;
    }

    // A round group has a bracket part before and after its children (in the visualisation); the others start and
    // end with text: the query with nothing, a square group and a quote with their brackets or quotes.
    /** @param {Container} container */
    const startsWithPart = (container) => container.type === 'group';
    /** @param {Container} container */
    const endsWithPart = (container) => container.type === 'group' || container.type === 'query';

    /**
     * The first full stop right after another part is a field of its own: heart.ti,ab. ends with the field '.'.
     * @param {Container} container
     * @returns {boolean}
     */
    function splitFirstFullStop(container) {
        for (let i = 0; i < container.children.length; i++) {
            const child = container.children[i];
            const afterPart = i > 0 || startsWithPart(container);
            if (child.type === 'text' && afterPart && child.text.startsWith('.')) {
                const rest = child.text.slice(1);
                container.children.splice(i, 1, {type: 'field', text: '.'},
                    .../** @type {Leaf[]} */ (rest ? [{type: 'text', text: rest}] : []));
                return true;
            }
            if (child.children && splitFirstFullStop(child)) {
                return true;
            }
        }
        return false;
    }

    // Text between two other parts is a term, unless it is only spaces. Text at the end of a quote or square group,
    // after another part, is a term if it starts with a letter or digit (spaces before a letter allowed).
    /** @param {Container} container */
    function markTerms(container) {
        const children = container.children;
        children.forEach((child, i) => {
            if (child.children) {
                markTerms(child);
                return;
            }
            if (child.type !== 'text' || !(i > 0 || startsWithPart(container) || container.type === 'query')) {
                return;
            }
            const beforePart = i < children.length - 1 || endsWithPart(container);
            if (beforePart ? /\S/.test(child.text) : /^( *[A-Za-z]|[0-9])/.test(child.text)) {
                child.type = 'term';
            }
        });
    }

    /**
     * The syntax tree of a query.
     * @param {string} query
     * @param {Operators | null} [operators] Of the chosen database.
     * @returns {Container} Its type is 'query'.
     */
    function parse(query, operators) {
        const tokens = MedsyntaxTokenizer.tokenize(query, operators);
        const tree = build(tokens, pairBrackets(tokens));
        joinTexts(tree);
        splitFirstFullStop(tree);
        markTerms(tree);
        return tree;
    }

    /**
     * The query text of a tree, or of a part of it.
     * @param {Node} node
     * @returns {string}
     */
    function treeText(node) {
        if (node.children) {
            const inner = node.children.map(treeText).join('');
            return node.type === 'group' ? '(' + inner + ')' : inner;
        }
        return node.text;
    }

    /**
     * All parts of the tree (depth first) for which test(node) is true.
     * @param {Node} node
     * @param {(node: Node) => boolean} test
     * @returns {Node[]}
     */
    function findNodes(node, test) {
        const found = test(node) ? [node] : [];
        (node.children || []).forEach((child) => found.push(...findNodes(child, test)));
        return found;
    }

    return {parse, treeText, findNodes};
})();
