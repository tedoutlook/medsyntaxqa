// The EDITOR: its start-up, the steps of a check (syntaxCheck), and its title, clear, demo and copy buttons. Importing
// it starts nothing: main.js calls setUpEditor and startEditor. The item modules import this one, never the other way
// round. Uses jQuery (a global).

import {MedsyntaxCleanQuery} from '../core/clean-query.js';
import {MedsyntaxParser} from '../core/parser.js';
import {MedsyntaxRules} from '../core/rules/index.js';
import {MedsyntaxStandaloneHost} from '../hosts/standalone-host.js';
import {MedsyntaxWorkspaceHost} from '../hosts/workspace-host.js';
import {MedsyntaxClipboard} from '../infra/clipboard.js';
import {MedsyntaxDirectCalls} from '../infra/direct-calls.js';
import {MedsyntaxProtocol} from '../infra/protocol.js';
import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';
import {MedsyntaxRenderTree} from '../ui/render-tree.js';
import {MedsyntaxScopeEditor} from '../ui/scope-editor.js';
import {MedsyntaxWarningsView} from '../ui/warnings-view.js';
import {grayscale} from './color-mode.js';
import {MedsyntaxLinkState} from './link-state.js';

/**
 * @import {HalfWidthCodes} from '../core/clean-query.js'
 * @import {Container, Node} from '../core/parser.js'
 * @import {Finding} from '../core/rules/index.js'
 * @import {Operators} from '../core/tokenizer.js'
 */

/**
 * The query box: always in the EDITOR.
 * @param {string} [id]
 * @returns {HTMLTextAreaElement}
 */
const textField = (id = 'query-input1') => /** @type {HTMLTextAreaElement} */ (document.getElementById(id));
/**
 * An element that is always in the EDITOR.
 * @param {string} id
 * @returns {HTMLElement}
 */
const pageElement = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

// The query that is shown: syntaxCheck skips input equal to it.
let stringLatestString = "";
let time = Date.now();
// The page the EDITOR runs in (hosts/): opened directly, or an item of the WORKSPACE (?ws=<id>). The EDITOR asks
// its host, instead of checking where it runs.
export const editorHost = (() => {
    const itemId = new URLSearchParams(window.location.search).get('ws');
    return itemId ? MedsyntaxWorkspaceHost.create(window, itemId, MedsyntaxProtocol, MedsyntaxDirectCalls)
        : MedsyntaxStandaloneHost.create(window);
})();
// The query and its title in the link (link-state.js)
export const editorLink = MedsyntaxLinkState.create(window, editorHost);
// Whether a scope edit may start now: main.js passes it to setUpEditor (scopeEditMayStart of item-keyboard.js, which
// waits while another item has one open; opened directly, no other item has one).
/** @type {(scope: JQuery) => boolean} */
let scopeEditMayStart = () => true;
// What follows each render of the visualisation or clear of the query, in this order: main.js passes it to setUpEditor
// (an item's query view, tree, references and database warnings; opened directly, nothing).
/** @type {Array<() => void>} */
let afterRender = [];
// The operators that only the item's database has (../databases.js): main.js passes it to setUpEditor (opened directly,
// there is no database).
/** @type {() => Operators | null} */
let databaseOperators = () => null;
// What the clean-up needs to write the full-width syntax of the item's database half-width (Ichushi-Web), or null: it
// stays as it is. main.js passes it to setUpEditor too.
/** @type {() => HalfWidthCodes | null} */
let databaseHalfWidth = () => null;

// Edits a part of the query in the visualisation (ui/scope-editor.js)
export const scopeEditor = MedsyntaxScopeEditor.create({
    target: pageElement('medsyntax-target1'),
    mayStart: (scope) => scopeEditMayStart(scope),
    asChecked(query) {
        const halfWidth = databaseHalfWidth();
        return halfWidth ? MedsyntaxCleanQuery.clean(query, {halfWidth}).text : query;
    },
    onConfirm(query) {
        textField().value = query;
        syntaxCheck('query-input1', 'medsyntax-target1', true);
    },
    onCancel: () => syntaxCheck('query-input1', 'medsyntax-target1', true),
    onEditMode: setEditMode,
});

// The listeners of the page. scopeEditMayStart(scope): whether a scope edit may start now; afterRender: the functions
// that follow each render, in order; operators: those that only the item's database has, asked at each render;
// halfWidth: what the clean-up needs for its full-width syntax, asked at the end of each finished action.
/**
 * The listeners of the page.
 * @param {{scopeEditMayStart: (scope: JQuery) => boolean, afterRender: Array<() => void>,
 *     operators: () => Operators | null, halfWidth: () => HalfWidthCodes | null}} options
 */
export function setUpEditor({scopeEditMayStart: mayStart, afterRender: followUps, operators, halfWidth}) {
    scopeEditMayStart = mayStart;
    afterRender = followUps;
    databaseOperators = operators;
    databaseHalfWidth = halfWidth;
    /**
     * @param {string} id
     * @param {string} type
     * @param {(event: Event) => void} listener
     */
    const on = (id, type, listener) => pageElement(id).addEventListener(type, listener);
    const check = () => syntaxCheck('query-input1', 'medsyntax-target1');

    // Every change, also without keys: pasted from the menu, dropped, dictated, autocorrected.
    on('query-title1', 'input', () => updateTitle('query-title1'));
    on('query-title1', 'focusin', () => setEditMode(true));
    on('query-title1', 'focusout', () => setEditMode(false));
    on('query-input1', 'keyup', check);
    // Text that comes in without keys: pasted from the menu, dropped, dictated, autocorrected. Not while an input
    // method composes a character (check rewrites the box, which would break it off): compositionend checks then.
    on('query-input1', 'input', (event) => {
        if (!(/** @type {InputEvent} */ (event)).isComposing) {
            check();
        }
    });
    on('query-input1', 'compositionend', check);
    on('query-input1', 'change', check);
    on('query-input1', 'click', check);
    on('query-input1', 'focusin', () => setEditMode(true));
    on('query-input1', 'focusout', () => {
        syntaxCheck('query-input1', 'medsyntax-target1', true);
        setEditMode(false);
    });
    on('clear-button', 'click', clearQuery);
    on('demo-button', 'click', showDemoQuery);
    on('copy-query-button', 'click', copyQueryToClipboard);
    on('copy-query-button', 'mouseout', resetCopyQueryTooltip);
    on('copy-link-button', 'click', copyLinkToClipboard);
    on('copy-link-button', 'mouseout', resetCopyLinkTooltip);

    $(document).click(function (event) {
        const $target = $(event.target);
        // Not in the dialog about an unfinished edit (unfinished-edit.js): it decides about the edit.
        // Nor for the input of an empty item (item.js) with nothing typed: there is nothing to cancel.
        if (!$target.closest('#dynamic-input, #unfinished-edit').length &&
            $('#dynamic-input').is(":visible") && !scopeEditor.isBlank()) {
            scopeEditor.cancel();
        }
    });

    editorHost.onHistoryChange(restoreFromLink);
    document.addEventListener('focusout', (event) => {
        if (/** @type {Element} */ (event.target).id === 'query-title1') {
            editorHost.flushLink();
        }
    });
}

// The query or title of the link in its field. Without one, what the user typed before the modules had loaded stays.
// (The browser itself never fills the fields in on a reload: autocomplete="off".)
/**
 * @param {string} id The query box or the title field.
 * @param {string} name
 */
function fillFromLink(id, name) {
    const text = editorLink.read(name);
    if (text !== '') {
        textField(id).value = text;
    }
}

/** The start-up: shows the query and title of the link. */
export function startEditor() {
    MedsyntaxWarningsView.hideAll();

    fillFromLink('query-input1', 'query');
    if (textField().value !== '') {
        syntaxCheck('query-input1', 'medsyntax-target1');
    }

    // with quotes to replace:
    // document.getElementById("demo2").innerText = '(COVID-19 [mh] OR COVID-19 Testing[mh] OR COVID-19 Vaccines[mh] OR SARS-CoV-2[mh] OR spike glycoprotein, COVID-19 virus [Supplementary Concept] OR ((Coronavirus[mh:noexp] OR Betacoronavirus[mh:noexp] OR Coronavirus Infections[mh:noexp]) AND (Disease Outbreaks[mh:noexp] OR Epidemics[mh:noexp] OR Pandemics[mh])) OR nCoV[tiab] OR nCoV[tt] OR 2019nCoV[tiab] OR 2019nCoV[tt] OR 19nCoV[tiab] OR 19nCoV[tt] OR COVID19*[tiab] OR COVID19*[tt] OR COVID[tiab] OR COVID[tt] OR SARS-CoV-2[tiab] OR SARS-CoV-2[tt] OR SARSCOV-2[tiab] OR SARSCOV-2[tt] OR SARS-COV2[tiab] OR SARS-COV2[tt] OR SARSCOV2[tiab] OR SARSCOV2[tt] OR SARS coronavirus 2[tiab] OR SARS coronavirus 2[tt] OR Severe Acute Respiratory Syndrome Coronavirus 2[tiab] OR Severe Acute Respiratory Syndrome Coronavirus 2[tt] OR ((severe acute respiratory syndrome[tiab] OR severe acute respiratory syndrome[tt]) AND (corona virus 2[tiab] OR corona virus 2[tt])) OR new coronavirus[tiab] OR (new[tt] AND coronavirus[tt]) OR novel coronavirus[tiab] OR novel coronavirus[tt] OR novel corona virus[tiab] OR (novel[tt] AND corona virus[tt]) OR novel CoV[tiab] OR (novel[tt] AND CoV[tt]) OR novel HCoV[tiab] OR (novel[tt] AND HCoV[tt]) OR ((“19″[tiab] OR “19”[tt] OR “2019”[tiab] OR “2019”[tt] OR Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR CoV[tiab] OR CoV[tt] OR HCoV[tiab] OR HCoV[tt])) OR longCOVID*[tiab] OR longCOVID*[tt] OR postCOVID*[tiab] OR postCOVID*[tt] OR postcoronavirus*[tiab] OR postcoronavirus*[tt] OR postSARS*[tiab] OR postSARS*[tt] OR ((coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR betacoronavirus*[tiab] OR betacoronavirus*[tt]) AND (outbreak*[tiab] OR outbreak*[tt] OR epidemic*[tiab] OR epidemic*[tt] OR pandemic*[tiab] OR pandemic*[tt] OR crisis[tiab] OR crisis[tt])) OR ((Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (pneumonia[tiab] OR pneumonia[tt]))) AND 2019/10/31:3000/12/31[Date – Publication]';
    // without errors:
    // document.getElementById("demo2").innerText = '(COVID-19 [mh] OR COVID-19 Testing[mh] OR COVID-19 Vaccines[mh] OR SARS-CoV-2[mh] OR spike glycoprotein, COVID-19 virus [Supplementary Concept] OR ((Coronavirus[mh:noexp] OR Betacoronavirus[mh:noexp] OR Coronavirus Infections[mh:noexp]) AND (Disease Outbreaks[mh:noexp] OR Epidemics[mh:noexp] OR Pandemics[mh])) OR nCoV[tiab] OR nCoV[tt] OR 2019nCoV[tiab] OR 2019nCoV[tt] OR 19nCoV[tiab] OR 19nCoV[tt] OR COVID19*[tiab] OR COVID19*[tt] OR COVID[tiab] OR COVID[tt] OR SARS-CoV-2[tiab] OR SARS-CoV-2[tt] OR SARSCOV-2[tiab] OR SARSCOV-2[tt] OR SARS-COV2[tiab] OR SARS-COV2[tt] OR SARSCOV2[tiab] OR SARSCOV2[tt] OR SARS coronavirus 2[tiab] OR SARS coronavirus 2[tt] OR Severe Acute Respiratory Syndrome Coronavirus 2[tiab] OR Severe Acute Respiratory Syndrome Coronavirus 2[tt] OR ((severe acute respiratory syndrome[tiab] OR severe acute respiratory syndrome[tt]) AND (corona virus 2[tiab] OR corona virus 2[tt])) OR new coronavirus[tiab] OR (new[tt] AND coronavirus[tt]) OR novel coronavirus[tiab] OR novel coronavirus[tt] OR novel corona virus[tiab] OR (novel[tt] AND corona virus[tt]) OR novel CoV[tiab] OR (novel[tt] AND CoV[tt]) OR novel HCoV[tiab] OR (novel[tt] AND HCoV[tt]) OR (("19"[tiab] OR "19"[tt] OR "2019"[tiab] OR "2019"[tt] OR Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR CoV[tiab] OR CoV[tt] OR HCoV[tiab] OR HCoV[tt])) OR longCOVID*[tiab] OR longCOVID*[tt] OR postCOVID*[tiab] OR postCOVID*[tt] OR postcoronavirus*[tiab] OR postcoronavirus*[tt] OR postSARS*[tiab] OR postSARS*[tt] OR ((coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR betacoronavirus*[tiab] OR betacoronavirus*[tt]) AND (outbreak*[tiab] OR outbreak*[tt] OR epidemic*[tiab] OR epidemic*[tt] OR pandemic*[tiab] OR pandemic*[tt] OR crisis[tiab] OR crisis[tt])) OR ((Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (pneumonia[tiab] OR pneumonia[tt]))) AND 2019/10/31:3000/12/31[Date – Publication]';
    //voor IFLA WLIC 2023:
    pageElement("demo2").innerText = '(( librarian* OR "information specialist" OR informationist* OR "information professional" OR "knowledge worker" OR "information scientist*" OR "information services" ) AND ( librar* AND (medical OR academic OR research OR special OR college OR junior )) AND (DE "library orientation" OR DE "learning" OR DE "information services" OR "User education" OR instruct* OR educat* OR orient* OR teach* OR curricul* OR train* OR pedagog* OR tutor* OR lesson* OR lectur* OR learn * OR webinar* ) )';
    fillFromLink('query-title1', 'querytitle');
    updateTitle("query-title1");

    const input = textField();
    MedsyntaxScopeEditor.fitTextarea(input);

    // In the WORKSPACE: the look of an item (hosts/workspace-host.js)
    editorHost.startUp();

    // The link of the opened page, as the start-up has made it: in place of the current entry, not as a Back step.
    editorHost.replaceStartLink();
}

function copyQueryToClipboard() {
    MedsyntaxClipboard.copy(textField().value,
        /** @type {HTMLInputElement} */ (pageElement("copy-query-text")), pageElement("copy-query-tooltip"));
}

function resetCopyQueryTooltip() {
    pageElement("copy-query-tooltip").textContent = "Copy query to clipboard";
}

/** Empties the query, its visualisation, warnings and link. */
export function clearQuery() {
    textField().value = '';
    editorLink.clear('query');
    pageElement("demo-button").hidden = false;
    $('#medsyntax-target1').text('');
    // No warnings for an empty query.
    MedsyntaxWarningsView.hideAll();
    // Forget the cleared text, so re-entering the same query renders it again
    // (syntaxCheck skips input equal to stringLatestString).
    stringLatestString = "";
    announceRendered();
    editorHost.flushLink();
}


/** Copies the page's link. */
export function copyLinkToClipboard() {
    editorHost.flushLink();
    MedsyntaxClipboard.copy(window.location.href,
        /** @type {HTMLInputElement} */ (pageElement("copy-link-text")), pageElement("copy-link-tooltip"));
}

function resetCopyLinkTooltip() {
    pageElement("copy-link-tooltip").textContent = "Copy link to clipboard";
}

/**
 * The page's title and the link follow the title field.
 * @param {string} titleId
 */
export function updateTitle(titleId) {
    const title = textField(titleId).value;
    document.title = 'MedSyntax: ' + title;
    editorLink.save('querytitle', title);
}

// Back and Forward change the link: show its query and title again. Without changing the link, so the history stays.
// Not in the WORKSPACE, whose items never add to the history (its host never calls this).
function restoreFromLink() {
    editorLink.restore(({query, title}) => {
        $("#query-title1").val(title);
        document.title = 'MedSyntax: ' + title;
        if (query === '') {
            clearQuery();
        } else {
            textField().value = query;
            stringLatestString = ''; // render it, also if it was shown before
            syntaxCheck('query-input1', 'medsyntax-target1');
        }
    });
}

/**
 * The query is already shown as it is now: don't render it again.
 * @param {string} query
 */
export function markAsShown(query) {
    stringLatestString = query;
}

// The visualisation or the query changed: what follows it (afterRender, from main.js). Each runs on its own, as
// listeners of an event did: one that throws is reported, and the others and the rest of the check still run.
function announceRendered() {
    afterRender.forEach((followUp) => {
        try {
            followUp();
        } catch (error) {
            reportError(error);
        }
    });
}

/**
 * The query box, title field or dynamic input got (true) or lost (false) the focus.
 * @param {boolean} trueFalse
 */
export function setEditMode(trueFalse) {
    console.log('setEditMode' + ' ' + trueFalse);
    editorHost.reportEditMode(trueFalse);
}

function showDemoQuery() {
    $("#query-input1").val($("#demo2").text());
    syntaxCheck("query-input1", "medsyntax-target1", true);
}

//*** Syntax highlighter code ***//

/**
 * Cleans up, parses, checks and renders the query, then runs afterRender.
 * @param {string} sourceElementId
 * @param {string} targetElementId
 * @param {boolean} [force] Also when the query is the one shown, and the end of a finished action.
 * @returns {false | undefined} false when there was nothing new to render.
 */
export function syntaxCheck(sourceElementId, targetElementId, force) {
    // console.log('syntaxCheck');
    let str = textField(sourceElementId).value;

    // Nothing new to render. This also keeps an open scope edit open; when the
    // query did change, rendering it again cancels that edit.
    if (stringLatestString && stringLatestString === str && !force) {
        return false;
    } else {
        stringLatestString = str;
    }

    const cleaned = MedsyntaxCleanQuery.clean(str, {collapseSpaces: Boolean(force),
        halfWidth: force ? databaseHalfWidth() : null});
    if (cleaned.replacedDoubleQuotes) {
        alert("Your input query included one (or some) unexpected types of double quote signs. "
            + "These quote signs have been replaced with regular double quote signs.");
    }
    if (cleaned.replacedSingleQuotes) {
        alert("Your input query included one (or some) unexpected types of single quote signs. "
            + "These quote signs have been replaced with regular single quote signs.");
    }
    str = cleaned.text;
    // Timed from here, after the alerts, which wait for the user (../infra/timing-marks.js)
    const checkStarted = performance.now();

    editorLink.save('query', str);

    pageElement("demo-button").hidden = str.trim() !== ''; // move somewhere else

    // An operator at the end is no mistake yet while the user types in the query box: leaving it checks again (force).
    checkAndRender(str, targetElementId, !force && document.activeElement === document.getElementById(sourceElementId));
    $("#query-input1").val(str);
    stringLatestString = str; // after clean-up, as it is now in the query box
    announceRendered();
    MedsyntaxTimingMarks.record(window, 'visualisation', '', performance.now() - checkStarted);
    if (force) {
        // A finished action: leaving the box, a scope edit, the demo. Typing waits for a pause.
        editorHost.flushLink();
    }
}

/**
 * Parses the cleaned-up query, checks it (core/rules/) and shows its warnings and visualisation.
 * @param {string} str
 * @param {string} targetElementId
 * @param {boolean} typing The user types in the query box: an operator at the end is no mistake yet.
 */
function checkAndRender(str, targetElementId, typing) {
    const tree = parseQuery(str);
    time = Date.now();
    const findings = MedsyntaxRules.check({text: str, tree}).filter((finding) => !(typing && finding.atEnd));
    console.log(randomMarker() + ' rules duration: ' + (Date.now() - time) + 'ms');
    MedsyntaxWarningsView.show(findings);
    renderParsedQuery(tree, targetElementId, findings);
    if (grayscale) {
        $("#search-string").css("filter", "grayscale(100%)");
    }
}

/**
 * Draws the shown query again, after a change of database (its operators). The query, the link and the alerts have
 * nothing to do with it, unless the database has its full-width syntax written half-width (Ichushi-Web): then the query
 * is cleaned up first, but not while the user is in the query box (leaving it does). Not when a syntaxCheck draws it
 * anyway: the query box has a newer query, or a scope edit is open, which this would close (accepting or cancelling it
 * draws the query).
 */
export function renderAgain() {
    const box = textField();
    if (!stringLatestString || box.value !== stringLatestString || scopeEditor.input()) {
        return;
    }
    const typing = document.activeElement === box;
    if (databaseHalfWidth() && !typing) {
        syntaxCheck('query-input1', 'medsyntax-target1', true);
        return;
    }
    checkAndRender(stringLatestString, 'medsyntax-target1', typing);
    announceRendered();
}

//*** Syntax parser: core/tokenizer.js, core/parser.js; rendering: ui/render-tree.js ***//

/**
 * The syntax tree of the query
 * @param {string} str
 */
function parseQuery(str) {
    time = Date.now();
    const tree = MedsyntaxParser.parse(str, databaseOperators());
    console.log(randomMarker() + ' parseQuery duration: ' + (Date.now() - time) + 'ms');
    return tree;
}

// A random marker for the timing logs
function randomMarker() {
    const length = 10;
    let result = '';
    const characters = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    return '@' + result + '@';
}

// The visualisation of the query, with the ambiguous ANDs and ORs of the findings marked. A scope edit can start
// from it only when the brackets and quotes are right.
/**
 * @param {Container} tree
 * @param {string} targetElementId
 * @param {Finding[]} findings
 */
function renderParsedQuery(tree, targetElementId, findings) {
    time = Date.now();
    /** @type {Map<Node, string>} */
    const marks = new Map();
    // An ambiguous-and finding always has both lists (core/rules/ambiguous-operators.js).
    findings.filter((finding) => finding.key === 'ambiguous-and').forEach((finding) => {
        /** @type {Node[]} */ (finding.and).forEach((node) => marks.set(node, 'boolean-error-and'));
        /** @type {Node[]} */ (finding.or).forEach((node) => marks.set(node, 'boolean-error-or'));
    });
    pageElement(targetElementId).replaceChildren(MedsyntaxRenderTree.renderTree(tree, marks));

    if (!MedsyntaxRules.structureIsBroken(findings)) {
        scopeEditor.enableHover();
    }

    console.log(randomMarker() + ' renderParsedQuery duration: ' + (Date.now() - time) + 'ms');
}
