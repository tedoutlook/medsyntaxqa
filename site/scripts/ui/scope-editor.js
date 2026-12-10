// The scope editor: hover over the visualisation to pick a scope, click to edit it in the dynamic input
// (#dynamic-input), Enter to confirm. Loaded by the EDITOR before editor.js, whose syntaxCheck and setEditMode it calls.
// The item scripts and unfinished-edit.js call its functions too. Clicking outside cancels an edit: editor.js.

// The width of the visualisation when the scope edit started, for the size of the dynamic input
let medsyntaxTargetWidth;

// Lets the pointer pick a scope in the visualisation, just rendered in this element
function enableScopeHover(targetElementId) {
    let elementForHover;
    $('#' + targetElementId + ' .search-string div').mousemove(function (event) {
        // console.log('elementForHover new?', (elementForHover !== this));
        if (elementForHover !== this) {
            if ($(this).hasClass('hover')) {
                // console.log('hover class already present');
                return false;
            }
            makeEditScope(targetElementId, this)
            elementForHover = this;
        }

        elementForHover = null;
        return false;
    });
}

// Determine edit scope
function makeEditScope(targetElementId, element) {
    // console.log('makeEditScope');
    $('#' + targetElementId + ' div').removeClass('hover');
    $('#' + targetElementId + ' div').off('mousedown');

    let selectionForHover = $(element);
    if ($(element).parent().hasClass('square-brackets')) {
        element = $(element).parent();
    }

    if ($(element).hasClass('brackets')) {
        selectionForHover = $(element).addClass('hover');
        selectionForHover.mousedown(function (event) {
            hoverMouseDown(event);
        });
    }

    try {
        addHoverThisAndNextElement(element);
    } catch (err) {
        // handle errors
    }
    try {
        addHoverThisAndPrevElement(element);
    } catch (err) {
        // handle errors
    }
}

function addHoverThisAndNextElement(element) {
    if (!$(element).hasClass('brackets')) {
        $(element).off('mousedown');
        $(element).addClass('hover');
        $(element).mousedown(function (event) {
            hoverMouseDown(event);
        });

        addHoverThisAndNextElement($(element).next())
    }
}

function addHoverThisAndPrevElement(element) {
    if (!$(element).hasClass('brackets')) {
        $(element).off('mousedown');
        $(element).addClass('hover');
        $(element).mousedown(function (event) {
            hoverMouseDown(event);
        });
        addHoverThisAndPrevElement($(element).prev())
    }
}

// Start edit on mouse down method
function hoverMouseDown(event) {
    event.preventDefault();
    startScopeEdit($(".hover"));
}

// Replace these neighbouring parts of the visualisation with the dynamic input. Returns whether it started: in
// the WORKSPACE it waits while another item has a scope edit open (scopeEditMayStart, item-keyboard.js).
function startScopeEdit(scope) {
    if (typeof scopeEditMayStart === 'function' && !scopeEditMayStart(scope)) {
        return false;
    }
    medsyntaxTargetWidth = $("#medsyntax-target1").width();
    $('.medsyntax-target div').off('mousemove');

    const text = scope.text();
    scope.wrapAll("<div class='newInputTarget' />");
    const input = createDynamicInput(text);
    $(".medsyntax-target .newInputTarget").replaceWith(input);
    textAreaAdjust(input, true, medsyntaxTargetWidth);
    input.focus();
    return true;
}

// The input of an empty item in the WORKSPACE (item.js), with nothing typed in it
function blankEmptyQueryInput() {
    const input = document.getElementById('dynamic-input');
    return Boolean(input && input.classList.contains('empty-query-input') && input.value.trim() === '');
}

// The dynamic input of a scope edit, holding text: Enter confirms it (onEnterDynamicInput). Not yet in the
// page; size it with textAreaAdjust once it is.
function createDynamicInput(text) {
    const input = $('<textarea id="dynamic-input" class="dynamic-input"' +
        ' onfocusin="setEditMode(true)" onfocusout="setEditMode(false)"/>')[0];
    input.value = text;
    $(input).on('keydown', function (e) {
        if (e.key === 'Enter') {
            onEnterDynamicInput();
        }
    });
    input.addEventListener("keyup", function () {
        textAreaAdjust(this, true, medsyntaxTargetWidth);
    });
    return input;
}

function onEnterDynamicInput() {
    if (blankEmptyQueryInput()) {
        return false; // nothing to enter
    }
    const emptyItem = $("#dynamic-input").hasClass('empty-query-input');
    const dyText = $("#dynamic-input").val();
    $("#dynamic-input").val(dyText.replace(/\n/g, ' '));
    $("#dynamic-input").append('<div id="entered-text">' + " " + $("#dynamic-input").val() + " " + '</div>');
    let str = $("#medsyntax-target1").text();

    // Only with the brackets and quotes right (core/rules/): the first that is wrong, in an alert
    const [problem] = MedsyntaxRules.structureFindings(str);
    if (problem) {
        alert(scopeEditProblemMessage(problem));
        $("#entered-text").remove();
        return false;
    }

    str = str.replace(/  +/g, ' ');
    if (emptyItem) {
        str = str.trim(); // it is the whole query
    }
    $("#query-input1").val(str);
    syntaxCheck("query-input1", "medsyntax-target1", true);
    return true;
}

// The alert for a finding that keeps a scope edit from being accepted
function scopeEditProblemMessage(finding) {
    const problem = {
        'quotes': () => 'number of ' + finding.quote + ' error',
        'round-brackets': () => '( or ) bracket error',
        'square-brackets': () => '[ or ] bracket error',
    }[finding.rule]();
    return problem + ': please fix before pressing Enter';
}

function textAreaAdjust(element, updateHeight, targetWidth) {
    element.style.height = "50px";
    if (targetWidth > 0) {
        if (bracketAncestorCount(element) > 0) {
            element.style.width = (targetWidth) - (bracketAncestorCount(element) * 25) + "px";
            // console.log(bracketAncestorCount(element));
        }
    } else {
        element.style.width = ($(window).width() - 200) + "px";
    }
    if (updateHeight) {
        element.style.height = "1px";
        element.style.height = (12 + element.scrollHeight) + "px";
    }
}

function bracketAncestorCount(element) {
    // number of brackets in ancestors
    let nodes = [];
    let element1 = element;
    nodes.push(element1);
    while (element1.parentElement) {
        if (element1.parentElement.classList.contains('brackets')) {
            nodes.unshift(element1.parentElement);
        }
        element1 = element1.parentElement;
    }
    return nodes.length;
}
