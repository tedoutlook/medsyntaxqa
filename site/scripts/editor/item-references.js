// References to other items (#3) in an item: an EDITOR embedded in the WORKSPACE (?ws=<id>). What is a reference:
// ../references.js. Does nothing in an EDITOR that is opened directly.

// From the WORKSPACE: a warning, and {key: {color, ink, title, problem}} for the references in this item's query
let knownReferences = {};
let knownWarning = '';

// The chips are drawn over the visualisation, because nested brackets change the colours inside them (a filter).
const chipsElement = document.createElement('div');
const referencesWarning = document.createElement('p');

// How the WORKSPACE's database writes a reference: '#', '' (Ovid) or 'S' (EBSCO). itemDatabase: item-database.js.
function itemReferencePrefix() {
    return MedsyntaxDatabases.referencePrefix(itemDatabase);
}

function visualisationElement() {
    return document.getElementById('search-string');
}

// [{key, node, start, end}] of the references in the visualisation, by text node. The text as a whole decides what
// a reference is: #1 is none in #1[tiab], which are two elements.
function visibleReferences() {
    const root = visualisationElement();
    if (!root) {
        return [];
    }
    const texts = [];
    let length = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        texts.push({node: walker.currentNode, from: length, to: length + walker.currentNode.length});
        length += walker.currentNode.length;
    }
    return findReferences(texts.map(({node}) => node.data).join(''), itemReferencePrefix()).flatMap(({key, marker, start, end}) => {
        const text = texts.find(({from, to}) => start >= from && end <= to);
        return text ? [{key, marker, node: text.node, start: start - text.from, end: end - text.from}] : [];
    });
}

// Spans: hovering and the keyboard tree walk through the divs and child nodes of the visualisation.
function drawReferences() {
    document.querySelectorAll('#medsyntax-target1 .item-ref').forEach((chip) => {
        const parent = chip.parentNode;
        chip.replaceWith(...chip.childNodes);
        parent.normalize();
    });
    const prefix = itemReferencePrefix();
    const references = visibleReferences();
    // From the end, so that the places before it in the same text stay right.
    [...references].reverse().forEach((reference) => {
        const {node, start, end} = reference;
        const key = referenceKey(reference, prefix); // #1 in Ovid has a problem that 1 doesn't have
        const known = knownReferences[key];
        if (!known || !node.parentElement.classList.contains('term')) {
            return;
        }
        const chip = document.createElement('span');
        chip.className = known.problem ? 'item-ref has-problem' : 'item-ref';
        chip.dataset.key = key;
        chip.title = known.problem ? node.data.slice(start, end) + ': ' + known.problem : known.title;
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        range.surroundContents(chip);
    });

    const problems = Object.entries(knownReferences).filter(([, known]) => known.problem);
    const inQuery = new Set(findReferences(queryBoxElement.value, prefix).map((found) => referenceKey(found, prefix)));
    referencesWarning.textContent = problems.filter(([key]) => inQuery.has(key))
        .map(([key, known]) => referenceText(key, prefix) + ': ' + known.problem + '.')
        .concat(commaHint(prefix), knownWarning || []).join(' ');
    referencesWarning.hidden = referencesWarning.textContent === '';
    drawChips();
    drawMarker();
}

// #1, #2 is no syntax of any database, so a comma or semicolon after a reference makes it none (references.js).
// [] or one hint, about the first.
function commaHint(prefix) {
    const [first] = referencesBeforeComma(queryBoxElement.value, prefix);
    if (!first) {
        return [];
    }
    const sign = first.endsWith(',') ? 'comma' : 'semicolon';
    return [`${first} is no reference: a ${sign} doesn't combine queries. Write ${prefix}1 OR ${prefix}2 (or AND).`];
}

function drawChips() {
    chipsElement.replaceChildren(...[...document.querySelectorAll('#medsyntax-target1 .item-ref')].map((chip) => {
        const known = knownReferences[chip.dataset.key];
        const rect = chip.getBoundingClientRect();
        const drawn = document.createElement('div');
        drawn.className = 'drawn-ref';
        drawn.textContent = chip.textContent;
        if (!known || known.problem) {
            drawn.classList.add('has-problem');
        } else {
            drawn.style.background = known.color;
            drawn.style.color = known.ink;
        }
        drawn.style.left = rect.left + window.scrollX + 'px';
        drawn.style.top = rect.top + window.scrollY + 'px';
        drawn.style.width = rect.width + 'px';
        drawn.style.height = rect.height + 'px';
        drawn.style.lineHeight = rect.height + 'px';
        return drawn;
    }));
}

// The WORKSPACE calls this, at once, when item numbers change: its link and the item then never differ. Also when
// its database changes (from, to: database ids or null), which can change how references are written (#1, 1, S1).
function renumberItemReferences(mapping, from = itemDatabase, to = from) {
    const prefix = MedsyntaxDatabases.referencePrefix(from);
    const newPrefix = MedsyntaxDatabases.referencePrefix(to);
    const box = queryBoxElement;
    const renumbered = renumberText(box.value, mapping, [box.selectionStart, box.selectionEnd], prefix, newPrefix);
    const input = scopeEditor.input();
    if (input) {
        renumberScopeEdit(input, mapping, prefix, newPrefix);
    }
    const changed = renumbered.text !== box.value;
    const hadFocus = document.activeElement === box;
    box.value = renumbered.text;
    setItemDatabase(to);
    if (!changed) {
        return;
    }
    if (input) {
        stringLatestString = box.value; // already shown: rendering it would close the edit
        editorLink.save('query', box.value);
        return;
    }
    syntaxCheck('query-input1', 'medsyntax-target1');
    if (hadFocus) {
        box.setSelectionRange(...renumbered.positions);
    }
}

// The text in the edit, and around it
function renumberScopeEdit(input, mapping, prefix, newPrefix) {
    [...visibleReferences()].reverse().forEach(({key, node, start, end}) => {
        const newKey = renumberedKey(key, mapping);
        node.replaceData(start, end - start, newPrefix + newKey);
        if (node.parentElement.classList.contains('item-ref')) {
            node.parentElement.dataset.key = newKey;
        }
    });
    const renumbered = renumberText(input.value, mapping, [input.selectionStart, input.selectionEnd], prefix, newPrefix);
    if (renumbered.text !== input.value) {
        input.value = renumbered.text;
        if (document.activeElement === input) {
            input.setSelectionRange(...renumbered.positions);
        }
    }
}

// Only in an item (hosts/workspace-host.js)
editorHost.setUpItem(() => {
    referencesWarning.id = 'warning-references';
    referencesWarning.className = 'warning-medsyntax';
    referencesWarning.hidden = true;
    MedsyntaxWarningsView.element('bracket-open').before(referencesWarning);

    // The query of the link is in the query box now (editor.js): renumberItemReferences works.
    $(document).ready(() => {
        // Not if one of the scripts did not load; then the WORKSPACE loads the item again.
        // The class is the last part of the start-up in editor.js, so nothing stopped it halfway.
        window.itemIsReady = document.body.classList.contains('ws-iframe-body')
            && typeof LZString === 'object' && typeof grayscale === 'boolean' && typeof openQueryBox === 'function'
            && typeof drawMarker === 'function' && typeof renumberText === 'function'
            && typeof setItemDatabase === 'function' && typeof MedsyntaxTokenizer === 'object'
            && typeof MedsyntaxParser === 'object' && typeof MedsyntaxRenderTree === 'object'
            && typeof MedsyntaxProtocol === 'object' && typeof MedsyntaxCleanQuery === 'object'
            && typeof MedsyntaxScopeEditor === 'object' && typeof MedsyntaxLinkState === 'object'
            && typeof MedsyntaxWarningsView === 'object' && typeof MedsyntaxClipboard === 'object';
    });
    chipsElement.id = 'item-refs';
    chipsElement.setAttribute('aria-hidden', 'true'); // the visualisation has the text
    markerElement.before(chipsElement);
    document.addEventListener('medsyntax:rendered', drawReferences);
    const visualisation = document.getElementById('medsyntax-target1');
    new ResizeObserver(drawChips).observe(visualisation);
    // A scope edit that starts or grows
    new MutationObserver(drawChips).observe(visualisation,
        {childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'rows', 'cols']});
    // From the WORKSPACE (protocol.js)
    MedsyntaxProtocol.onWorkspaceMessage(window, 'references', ({references, warning}) => {
        knownReferences = references;
        knownWarning = warning;
        drawReferences();
    });
});
