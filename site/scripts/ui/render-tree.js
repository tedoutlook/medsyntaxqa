// Syntax tree (core/parser.js) → the DOM of the visualisation.
//
// Every part is a div with the class the rest of the EDITOR looks for (.term, .boolean.and, .brackets, ...). Text
// goes in as text, never as HTML. A part can get extra classes (marks: a Map from tree node to class name), such as
// the boolean-error-and of a finding.

/** @import {Container, Node} from '../core/parser.js' */

export const MedsyntaxRenderTree = (() => {
    /** @type {Record<string, string>} */
    const classes = {
        'term': 'term',
        'quote': 'quote-term',
        'field': 'embase',
        'proximity': 'near',
        'group': 'brackets',
        'square-group': 'square-brackets',
    };
    /** @type {Record<string, string>} */
    const operatorClasses = {AND: 'boolean and', OR: 'boolean or', NOT: 'boolean not', 'AND NOT': 'boolean not'};
    /** @type {Record<string, string>} */
    const doubleOperatorClasses = {AND: 'double-boolean-and', OR: 'double-boolean-or'};
    /** @type {Record<string, string>} */
    const unpairedBracketClasses = {
        '(': 'lonely-bracket-open', ')': 'lonely-bracket-close',
        '[': 'lonely-square-bracket-open', ']': 'lonely-square-bracket-close',
    };

    /**
     * @param {string} [className]
     * @param {string} [text]
     * @param {string} [id]
     * @returns {HTMLDivElement}
     */
    function div(className, text, id) {
        const element = document.createElement('div');
        if (id) {
            element.id = id;
        }
        if (className) {
            element.className = className;
        }
        if (text !== undefined) {
            element.textContent = text;
        }
        return element;
    }

    /**
     * @param {Node} node
     * @param {Map<Node, string>} marks
     * @returns {HTMLElement | Text}
     */
    function renderNode(node, marks) {
        const element = renderPart(node, marks);
        if (marks.has(node)) {
            // Only parts that are elements are marked (operators and the like), never text.
            /** @type {HTMLElement} */ (element).classList.add(/** @type {string} */ (marks.get(node)));
        }
        return element;
    }

    /**
     * @param {Node} node
     * @param {Map<Node, string>} marks
     * @returns {HTMLElement | Text}
     */
    function renderPart(node, marks) {
        // Only for the containers below.
        const renderChildren = () => /** @type {Container} */ (node).children.map((child) => renderNode(child, marks));
        switch (node.type) {
            case 'text':
                return document.createTextNode(node.text);
            case 'operator':
                // an AND that is only a space: the styles show the word, so the text stays that of the query
                return div(operatorClasses[/** @type {string} */ (node.operator)] + (node.implicit ? ' implicit' : ''),
                    node.text);
            case 'double-operator':
                return div(doubleOperatorClasses[/** @type {string} */ (node.operator)], node.text);
            case 'unpaired-bracket':
                return div(unpairedBracketClasses[node.text], node.text);
            case 'proximity':
                // a space after it, as it has always had
                return div(classes[node.type], node.text + ' ');
            case 'group': {
                const element = div(classes[node.type]);
                element.append(div('bracket-open', '('), ...renderChildren(), div('bracket-close', ')'));
                return element;
            }
            case 'quote':
            case 'square-group': {
                const element = div(classes[node.type]);
                element.append(...renderChildren());
                return element;
            }
            default:
                return div(classes[node.type], node.text);
        }
    }

    /**
     * The visualisation of a query: div#search-string with an empty div.dummy before and after the parts.
     * @param {Container} tree
     * @param {Map<Node, string>} [marks] Extra classes of parts.
     * @returns {HTMLDivElement}
     */
    function renderTree(tree, marks = new Map()) {
        const element = div('search-string', undefined, 'search-string');
        element.append(div('dummy'), ...tree.children.map((child) => renderNode(child, marks)), div('dummy'));
        return element;
    }

    return {renderTree};
})();
