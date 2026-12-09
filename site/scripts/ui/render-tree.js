// Syntax tree (core/parser.js) → the DOM of the visualisation. Loaded by the EDITOR.
//
// Every part is a div with the class the rest of the EDITOR looks for (.term, .boolean.and, .brackets, ...). Text
// goes in as text, never as HTML. A part can get extra classes (marks: a Map from tree node to class name), such as
// the boolean-error-and of a finding.

const MedsyntaxRenderTree = (() => {
    const classes = {
        'term': 'term',
        'quote': 'quote-term',
        'field': 'embase',
        'proximity': 'near',
        'group': 'brackets',
        'square-group': 'square-brackets',
    };
    const operatorClasses = {AND: 'boolean and', OR: 'boolean or', NOT: 'boolean not'};
    const doubleOperatorClasses = {AND: 'double-boolean-and', OR: 'double-boolean-or'};
    const unpairedBracketClasses = {
        '(': 'lonely-bracket-open', ')': 'lonely-bracket-close',
        '[': 'lonely-square-bracket-open', ']': 'lonely-square-bracket-close',
    };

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

    function renderNode(node, marks) {
        const element = renderPart(node, marks);
        if (marks.has(node)) {
            element.classList.add(marks.get(node));
        }
        return element;
    }

    function renderPart(node, marks) {
        const renderChildren = () => node.children.map((child) => renderNode(child, marks));
        switch (node.type) {
            case 'text':
                return document.createTextNode(node.text);
            case 'operator':
                return div(operatorClasses[node.operator], node.text);
            case 'double-operator':
                return div(doubleOperatorClasses[node.operator], node.text);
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

    // The visualisation of a query: div#search-string with an empty div.dummy before and after the parts
    function renderTree(tree, marks = new Map()) {
        const element = div('search-string', undefined, 'search-string');
        element.append(div('dummy'), ...tree.children.map((child) => renderNode(child, marks)), div('dummy'));
        return element;
    }

    return {renderTree};
})();
