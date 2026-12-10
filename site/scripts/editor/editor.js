let stringLatestString = "";
let time = Date.now();
// The page the EDITOR runs in (hosts/): opened directly, or an item of the WORKSPACE (?ws=<id>). The EDITOR asks
// its host, instead of checking where it runs.
const editorHost = (() => {
    const itemId = new URLSearchParams(window.location.search).get('ws');
    return itemId ? MedsyntaxWorkspaceHost.create(window, itemId, MedsyntaxProtocol)
        : MedsyntaxStandaloneHost.create(window);
})();
// The query and its title in the link (link-state.js)
const editorLink = MedsyntaxLinkState.create(window, editorHost);
// Edits a part of the query in the visualisation (ui/scope-editor.js)
const scopeEditor = MedsyntaxScopeEditor.create({
    target: document.getElementById('medsyntax-target1'),
    // In the WORKSPACE it waits while another item has a scope edit open (item-keyboard.js, loaded later).
    mayStart: (scope) => typeof scopeEditMayStart !== 'function' || scopeEditMayStart(scope),
    onConfirm(query) {
        document.getElementById('query-input1').value = query;
        syntaxCheck('query-input1', 'medsyntax-target1', true);
    },
    onCancel: () => syntaxCheck('query-input1', 'medsyntax-target1', true),
    onEditMode: setEditMode,
});

$(document).ready(function () {
    $(document).click(function (event) {
        const $target = $(event.target);
        // Not in the dialog about an unfinished edit (unfinished-edit.js): it decides about the edit.
        // Nor for the input of an empty item (item.js) with nothing typed: there is nothing to cancel.
        if (!$target.closest('#dynamic-input, #unfinished-edit').length &&
            $('#dynamic-input').is(":visible") && !scopeEditor.isBlank()) {
            scopeEditor.cancel();
        }
    });

    MedsyntaxWarningsView.hideAll();

    if (location.search.length > 1) {
        let queryInput1 = $("#query-input1")
        queryInput1.val(editorLink.read('query'));
        if (queryInput1.val() !== "") {
            syntaxCheck("query-input1", "medsyntax-target1");
        }
    }

    // with quotes to replace:
    // document.getElementById("demo2").innerText = '(COVID-19 [mh] OR COVID-19 Testing[mh] OR COVID-19 Vaccines[mh] OR SARS-CoV-2[mh] OR spike glycoprotein, COVID-19 virus [Supplementary Concept] OR ((Coronavirus[mh:noexp] OR Betacoronavirus[mh:noexp] OR Coronavirus Infections[mh:noexp]) AND (Disease Outbreaks[mh:noexp] OR Epidemics[mh:noexp] OR Pandemics[mh])) OR nCoV[tiab] OR nCoV[tt] OR 2019nCoV[tiab] OR 2019nCoV[tt] OR 19nCoV[tiab] OR 19nCoV[tt] OR COVID19*[tiab] OR COVID19*[tt] OR COVID[tiab] OR COVID[tt] OR SARS-CoV-2[tiab] OR SARS-CoV-2[tt] OR SARSCOV-2[tiab] OR SARSCOV-2[tt] OR SARS-COV2[tiab] OR SARS-COV2[tt] OR SARSCOV2[tiab] OR SARSCOV2[tt] OR SARS coronavirus 2[tiab] OR SARS coronavirus 2[tt] OR Severe Acute Respiratory Syndrome Coronavirus 2[tiab] OR Severe Acute Respiratory Syndrome Coronavirus 2[tt] OR ((severe acute respiratory syndrome[tiab] OR severe acute respiratory syndrome[tt]) AND (corona virus 2[tiab] OR corona virus 2[tt])) OR new coronavirus[tiab] OR (new[tt] AND coronavirus[tt]) OR novel coronavirus[tiab] OR novel coronavirus[tt] OR novel corona virus[tiab] OR (novel[tt] AND corona virus[tt]) OR novel CoV[tiab] OR (novel[tt] AND CoV[tt]) OR novel HCoV[tiab] OR (novel[tt] AND HCoV[tt]) OR ((“19″[tiab] OR “19”[tt] OR “2019”[tiab] OR “2019”[tt] OR Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR CoV[tiab] OR CoV[tt] OR HCoV[tiab] OR HCoV[tt])) OR longCOVID*[tiab] OR longCOVID*[tt] OR postCOVID*[tiab] OR postCOVID*[tt] OR postcoronavirus*[tiab] OR postcoronavirus*[tt] OR postSARS*[tiab] OR postSARS*[tt] OR ((coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR betacoronavirus*[tiab] OR betacoronavirus*[tt]) AND (outbreak*[tiab] OR outbreak*[tt] OR epidemic*[tiab] OR epidemic*[tt] OR pandemic*[tiab] OR pandemic*[tt] OR crisis[tiab] OR crisis[tt])) OR ((Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (pneumonia[tiab] OR pneumonia[tt]))) AND 2019/10/31:3000/12/31[Date – Publication]';
    // without errors:
    // document.getElementById("demo2").innerText = '(COVID-19 [mh] OR COVID-19 Testing[mh] OR COVID-19 Vaccines[mh] OR SARS-CoV-2[mh] OR spike glycoprotein, COVID-19 virus [Supplementary Concept] OR ((Coronavirus[mh:noexp] OR Betacoronavirus[mh:noexp] OR Coronavirus Infections[mh:noexp]) AND (Disease Outbreaks[mh:noexp] OR Epidemics[mh:noexp] OR Pandemics[mh])) OR nCoV[tiab] OR nCoV[tt] OR 2019nCoV[tiab] OR 2019nCoV[tt] OR 19nCoV[tiab] OR 19nCoV[tt] OR COVID19*[tiab] OR COVID19*[tt] OR COVID[tiab] OR COVID[tt] OR SARS-CoV-2[tiab] OR SARS-CoV-2[tt] OR SARSCOV-2[tiab] OR SARSCOV-2[tt] OR SARS-COV2[tiab] OR SARS-COV2[tt] OR SARSCOV2[tiab] OR SARSCOV2[tt] OR SARS coronavirus 2[tiab] OR SARS coronavirus 2[tt] OR Severe Acute Respiratory Syndrome Coronavirus 2[tiab] OR Severe Acute Respiratory Syndrome Coronavirus 2[tt] OR ((severe acute respiratory syndrome[tiab] OR severe acute respiratory syndrome[tt]) AND (corona virus 2[tiab] OR corona virus 2[tt])) OR new coronavirus[tiab] OR (new[tt] AND coronavirus[tt]) OR novel coronavirus[tiab] OR novel coronavirus[tt] OR novel corona virus[tiab] OR (novel[tt] AND corona virus[tt]) OR novel CoV[tiab] OR (novel[tt] AND CoV[tt]) OR novel HCoV[tiab] OR (novel[tt] AND HCoV[tt]) OR (("19"[tiab] OR "19"[tt] OR "2019"[tiab] OR "2019"[tt] OR Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR CoV[tiab] OR CoV[tt] OR HCoV[tiab] OR HCoV[tt])) OR longCOVID*[tiab] OR longCOVID*[tt] OR postCOVID*[tiab] OR postCOVID*[tt] OR postcoronavirus*[tiab] OR postcoronavirus*[tt] OR postSARS*[tiab] OR postSARS*[tt] OR ((coronavirus*[tiab] OR coronavirus*[tt] OR corona virus*[tiab] OR corona virus*[tt] OR betacoronavirus*[tiab] OR betacoronavirus*[tt]) AND (outbreak*[tiab] OR outbreak*[tt] OR epidemic*[tiab] OR epidemic*[tt] OR pandemic*[tiab] OR pandemic*[tt] OR crisis[tiab] OR crisis[tt])) OR ((Wuhan[tiab] OR Wuhan[tt] OR Hubei[tiab] OR Hubei[tt]) AND (pneumonia[tiab] OR pneumonia[tt]))) AND 2019/10/31:3000/12/31[Date – Publication]';
    //voor IFLA WLIC 2023:
    document.getElementById("demo2").innerText = '(( librarian* OR "information specialist" OR informationist* OR "information professional" OR "knowledge worker" OR "information scientist*" OR "information services" ) AND ( librar* AND (medical OR academic OR research OR special OR college OR junior )) AND (DE "library orientation" OR DE "learning" OR DE "information services" OR "User education" OR instruct* OR educat* OR orient* OR teach* OR curricul* OR train* OR pedagog* OR tutor* OR lesson* OR lectur* OR learn * OR webinar* ) )';
    $("#query-title1").val(editorLink.read('querytitle'));
    updateTitle("query-title1");

    const input = document.getElementById("query-input1");
    MedsyntaxScopeEditor.fitTextarea(input);

    // In the WORKSPACE: the look of an item (hosts/workspace-host.js)
    editorHost.startUp();

    // The link of the opened page, as the start-up has made it: in place of the current entry, not as a Back step.
    editorHost.replaceStartLink();
});

function copyQueryToClipboard() {
    MedsyntaxClipboard.copy(document.getElementById("query-input1").value,
        document.getElementById("copy-query-text"), document.getElementById("copy-query-tooltip"));
}

function resetCopyQueryTooltip() {
    document.getElementById("copy-query-tooltip").textContent = "Copy query to clipboard";
}

function clearQuery() {
    document.getElementById('query-input1').value = null;
    editorLink.clear('query');
    document.getElementById("demo-button").hidden = false;
    $('#medsyntax-target1').text('');
    // No warnings for an empty query.
    MedsyntaxWarningsView.hideAll();
    // Forget the cleared text, so re-entering the same query renders it again
    // (syntaxCheck skips input equal to stringLatestString).
    stringLatestString = "";
    announceRendered();
    editorHost.flushLink();
}


function copyLinkToClipboard() {
    editorHost.flushLink();
    MedsyntaxClipboard.copy(window.location.href,
        document.getElementById("copy-link-text"), document.getElementById("copy-link-tooltip"));
}

function resetCopyLinkTooltip() {
    document.getElementById("copy-link-tooltip").textContent = "Copy link to clipboard";
}

function updateTitle(titleId) {
    const title = document.getElementById(titleId).value;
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
            document.getElementById('query-input1').value = query;
            stringLatestString = ''; // render it, also if it was shown before
            syntaxCheck('query-input1', 'medsyntax-target1');
        }
    });
}

editorHost.onHistoryChange(restoreFromLink);
document.addEventListener('focusout', (event) => {
    if (event.target.id === 'query-title1') {
        editorHost.flushLink();
    }
});

// Tells item.js and item-keyboard.js that the visualisation or the query changed.
function announceRendered() {
    document.dispatchEvent(new CustomEvent('medsyntax:rendered'));
}

function setEditMode(trueFalse) {
    console.log('setEditMode' + ' ' + trueFalse);
    editorHost.reportEditMode(trueFalse);
}

function showDemoQuery() {
    $("#query-input1").val($("#demo2").text());
    syntaxCheck("query-input1", "medsyntax-target1", true);
}

//*** Syntax highlighter code ***//

function syntaxCheck(sourceElementId, targetElementId, force) {
    // console.log('syntaxCheck');
    let str = document.getElementById(sourceElementId).value;

    // Nothing new to render. This also keeps an open scope edit open; when the
    // query did change, rendering it again cancels that edit.
    if (stringLatestString && stringLatestString === str && !force) {
        return false;
    } else {
        stringLatestString = str;
    }

    const cleaned = MedsyntaxCleanQuery.clean(str, {collapseSpaces: Boolean(force)});
    if (cleaned.replacedDoubleQuotes) {
        alert("Your input query included one (or some) unexpected types of double quote signs. "
            + "These quote signs have been replaced with regular double quote signs.");
    }
    if (cleaned.replacedSingleQuotes) {
        alert("Your input query included one (or some) unexpected types of single quote signs. "
            + "These quote signs have been replaced with regular single quote signs.");
    }
    str = cleaned.text;

    editorLink.save('query', str);

    document.getElementById("demo-button").hidden = true; // move somewhere else

    const tree = parseQuery(str);
    // The checks: core/rules/
    time = Date.now();
    const findings = MedsyntaxRules.check({text: str, tree});
    console.log(randomMarker() + ' rules duration: ' + (Date.now() - time) + 'ms');
    MedsyntaxWarningsView.show(findings);
    renderParsedQuery(tree, targetElementId, findings);
    if (grayscale) {
        $("#search-string").css("filter", "grayscale(100%)");
    }
    $("#query-input1").val(str);
    stringLatestString = str; // after clean-up, as it is now in the query box
    announceRendered();
    if (force) {
        // A finished action: leaving the box, a scope edit, the demo. Typing waits for a pause.
        editorHost.flushLink();
    }
}

//*** Syntax parser: core/tokenizer.js, core/parser.js; rendering: ui/render-tree.js ***//

// The syntax tree of the query
function parseQuery(str) {
    time = Date.now();
    const tree = MedsyntaxParser.parse(str);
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
function renderParsedQuery(tree, targetElementId, findings) {
    time = Date.now();
    const marks = new Map();
    findings.filter((finding) => finding.key === 'ambiguous-and').forEach((finding) => {
        finding.and.forEach((node) => marks.set(node, 'boolean-error-and'));
        finding.or.forEach((node) => marks.set(node, 'boolean-error-or'));
    });
    document.getElementById(targetElementId).replaceChildren(MedsyntaxRenderTree.renderTree(tree, marks));

    if (!MedsyntaxRules.structureIsBroken(findings)) {
        scopeEditor.enableHover();
    }

    console.log(randomMarker() + ' renderParsedQuery duration: ' + (Date.now() - time) + 'ms');
}
