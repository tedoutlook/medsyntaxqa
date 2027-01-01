// References to other items (#3) in an item: an EDITOR embedded in the WORKSPACE (?ws=<id>). What is a reference:
// ../references.js. Does nothing in an EDITOR that is opened directly.

import {MedsyntaxDatabases} from '../databases.js';
import {MedsyntaxProtocol} from '../infra/protocol.js';
import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';
import {findReferences, referenceKey, referenceText, referencesBeforeComma, renumberText, renumberedKey}
    from '../references.js';
import {MedsyntaxWarningsView} from '../ui/warnings-view.js';
import {editorHost, editorLink, markAsShown, scopeEditor, syntaxCheck} from './editor.js';
import {itemDatabase, itemHalfWidth, setItemDatabase} from './item-database.js';
import {drawMarker, markerElement} from './item-keyboard.js';
import {queryBoxElement} from './item.js';

/** @import {ReferenceLook} from '../infra/protocol.js' */

/**
 * A reference in the visualisation, in one text node.
 * @typedef {object} VisibleReference
 * @property {string} key
 * @property {string} marker
 * @property {Text} node
 * @property {number} start
 * @property {number} end
 */

// From the WORKSPACE: a warning, and {key: {color, ink, title, problem}} for the references in this item's query
/** @type {Record<string, ReferenceLook>} */
let knownReferences = {};
let knownWarning = '';

// The chips are drawn over the visualisation, because nested brackets change the colours inside them (a filter).
const chipsElement = document.createElement('div');
const referencesWarning = document.createElement('p');

// How the WORKSPACE's database writes a reference: '#', '' (Ovid) or 'S' (EBSCO). itemDatabase: item-database.js.
/** @returns {string} */
function itemReferencePrefix() {
    return MedsyntaxDatabases.referencePrefix(itemDatabase);
}

function visualisationElement() {
    return document.getElementById('search-string');
}

// [{key, node, start, end}] of the references in the visualisation, by text node. The text as a whole decides what
// a reference is: #1 is none in #1[tiab], which are two elements.
/** @returns {VisibleReference[]} */
function visibleReferences() {
    const root = visualisationElement();
    if (!root) {
        return [];
    }
    /** @type {Array<{node: Text, from: number, to: number}>} */
    const texts = [];
    let length = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        // SHOW_TEXT: only text nodes.
        const node = /** @type {Text} */ (walker.currentNode);
        texts.push({node, from: length, to: length + node.length});
        length += node.length;
    }
    return findReferences(texts.map(({node}) => node.data).join(''), itemReferencePrefix()).flatMap(({key, marker, start, end}) => {
        const text = texts.find(({from, to}) => start >= from && end <= to);
        return text ? [{key, marker, node: text.node, start: start - text.from, end: end - text.from}] : [];
    });
}

// Spans: hovering and the keyboard tree walk through the divs and child nodes of the visualisation.
/** Draws the chips and warnings of the item's references. */
export function drawReferences() {
    document.querySelectorAll('#medsyntax-target1 .item-ref').forEach((chip) => {
        // A chip is always inside the visualisation.
        const parent = /** @type {ParentNode & Node} */ (chip.parentNode);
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
        // Text in the visualisation is always in an element.
        if (!known || !/** @type {HTMLElement} */ (node.parentElement).classList.contains('term')) {
            return;
        }
        const chip = document.createElement('span');
        chip.className = known.problem ? 'item-ref has-problem' : 'item-ref';
        chip.dataset.key = key;
        // Without a problem the WORKSPACE sends the title (workspace.js).
        chip.title = known.problem ? node.data.slice(start, end) + ': ' + known.problem
            : /** @type {string} */ (known.title);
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
/**
 * @param {string} prefix
 * @returns {string[]}
 */
function commaHint(prefix) {
    const [first] = referencesBeforeComma(queryBoxElement.value, prefix);
    if (!first) {
        return [];
    }
    const sign = first.endsWith(',') ? 'comma' : 'semicolon';
    return [`${first} is no reference: a ${sign} doesn't combine queries. Write ${prefix}1 OR ${prefix}2 (or AND).`];
}

function drawChips() {
    /** @type {NodeListOf<HTMLElement>} */
    const chips = document.querySelectorAll('#medsyntax-target1 .item-ref');
    chipsElement.replaceChildren(...[...chips].map((chip) => {
        const known = knownReferences[/** @type {string} */ (chip.dataset.key)];
        const rect = chip.getBoundingClientRect();
        const drawn = document.createElement('div');
        drawn.className = 'drawn-ref';
        drawn.textContent = chip.textContent;
        if (!known || known.problem) {
            drawn.classList.add('has-problem');
        } else {
            drawn.style.background = /** @type {string} */ (known.color);
            drawn.style.color = /** @type {string} */ (known.ink);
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
/**
 * Renumbers the item's references, and writes them for another database. A change of database also cleans up the query as
 * a finished action does (several spaces become one, and for Ichushi-Web full-width syntax becomes half-width).
 * @param {Record<string, string>} mapping
 * @param {string | null} [from]
 * @param {string | null} [to]
 */
export function renumberItemReferences(mapping, from = itemDatabase, to = from) {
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
        markAsShown(box.value); // rendering it would close the edit
        editorLink.save('query', box.value);
        return;
    }
    // A new database can have its full-width syntax written half-width: renderAgain left that to this check.
    syntaxCheck('query-input1', 'medsyntax-target1', from !== to && !hadFocus && itemHalfWidth() !== null);
    if (hadFocus) {
        // Two positions in, two out.
        box.setSelectionRange(.../** @type {[number, number]} */ (renumbered.positions));
    }
}

/**
 * The text in the edit, and around it
 * @param {HTMLTextAreaElement} input
 * @param {Record<string, string>} mapping
 * @param {string} prefix
 * @param {string} newPrefix
 */
function renumberScopeEdit(input, mapping, prefix, newPrefix) {
    [...visibleReferences()].reverse().forEach(({key, node, start, end}) => {
        const newKey = renumberedKey(key, mapping);
        node.replaceData(start, end - start, newPrefix + newKey);
        const parent = /** @type {HTMLElement} */ (node.parentElement);
        if (parent.classList.contains('item-ref')) {
            parent.dataset.key = newKey;
        }
    });
    const renumbered = renumberText(input.value, mapping, [input.selectionStart, input.selectionEnd], prefix, newPrefix);
    if (renumbered.text !== input.value) {
        input.value = renumbered.text;
        if (document.activeElement === input) {
            input.setSelectionRange(.../** @type {[number, number]} */ (renumbered.positions));
        }
    }
}

// Only in an item (hosts/workspace-host.js)
/** Only in an item: its references. */
export const setUpItemReferences = () => editorHost.setUpItem(() => {
    referencesWarning.id = 'warning-references';
    referencesWarning.className = 'warning-medsyntax';
    referencesWarning.hidden = true;
    MedsyntaxWarningsView.element('bracket-open').before(referencesWarning);

    chipsElement.id = 'item-refs';
    chipsElement.setAttribute('aria-hidden', 'true'); // the visualisation has the text
    markerElement.before(chipsElement);
    const visualisation = /** @type {HTMLElement} */ (document.getElementById('medsyntax-target1'));
    new ResizeObserver(drawChips).observe(visualisation);
    // A scope edit that starts or grows
    new MutationObserver(drawChips).observe(visualisation,
        {childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'rows', 'cols']});
    // From the WORKSPACE (protocol.js)
    MedsyntaxProtocol.onWorkspaceMessage(window, 'references', ({references, warning}) => {
        knownReferences = references;
        knownWarning = warning;
        drawReferences();
        MedsyntaxTimingMarks.end(window, 'references');
    });
});
