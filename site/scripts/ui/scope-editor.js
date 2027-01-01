// The scope editor: hover over the visualisation to pick a scope, click to edit it in the dynamic input
// (#dynamic-input), Enter to confirm. editor.js creates it (scopeEditor) and passes in what it needs; the item modules
// and unfinished-edit.js use that one too. Uses jQuery (a global) and core/rules/.
//
// create({target, mayStart, asChecked, onConfirm, onCancel, onEditMode})
//   target             the element of the visualisation
//   mayStart(scope)    whether an edit may start now
//   asChecked(query)   the query as its brackets and quotes are checked: with full-width ones half-width, if the
//                      clean-up after onConfirm writes them so
//   onConfirm(query)   an edit was accepted: the new query. Renders it, which removes the dynamic input.
//   onCancel()         an edit is cancelled: renders the query as it was
//   onEditMode(editing)  the dynamic input got or lost the focus
// →
//   enableHover()      lets the pointer pick a scope in the visualisation; after each rendering
//   start(scope)       replaces these neighbouring parts (jQuery) of the visualisation with the dynamic input. Returns
//                      whether it started.
//   confirm()          accepts the edit, as Enter. Returns false if it can't be (an alert says why): it stays open.
//                      Also false, and nothing happens, when no edit is open.
//   cancel()           undoes the edit
//   input()            the dynamic input in the page, or null
//   isBlank()          whether that is the input of an empty item (item.js) with nothing typed in it
//   createInput(text)  a dynamic input, not yet in the page; size it with fitTextarea once it is
// fitTextarea(element, updateHeight, targetWidth)   sizes a textarea, also the query box

import {MedsyntaxRules} from '../core/rules/index.js';

/** @import {Finding} from '../core/rules/index.js' */

/**
 * What create needs (the list above).
 * @typedef {object} ScopeEditorOptions
 * @property {HTMLElement} target
 * @property {(scope: JQuery) => boolean} mayStart
 * @property {(query: string) => string} asChecked
 * @property {(query: string) => void} onConfirm
 * @property {() => void} onCancel
 * @property {(editing: boolean) => void} onEditMode
 */
/**
 * The scope editor (the list above).
 * @typedef {object} ScopeEditor
 * @property {() => void} enableHover
 * @property {(scope: JQuery) => boolean} start
 * @property {() => boolean} confirm
 * @property {() => void} cancel
 * @property {() => HTMLTextAreaElement | null} input
 * @property {() => boolean} isBlank
 * @property {(text: string) => HTMLTextAreaElement} createInput
 */

export const MedsyntaxScopeEditor = (() => {
    /**
     * Size a textarea, also the query box.
     * @param {HTMLTextAreaElement} element
     * @param {boolean} [updateHeight]
     * @param {number} [targetWidth] The width of the visualisation; without it, the window's.
     */
    function fitTextarea(element, updateHeight, targetWidth) {
        element.style.height = "50px";
        if ((targetWidth ?? 0) > 0) {
            const width = /** @type {number} */ (targetWidth);
            if (bracketAncestorCount(element) > 0) {
                element.style.width = (width) - (bracketAncestorCount(element) * 25) + "px";
            }
        } else {
            element.style.width = (/** @type {number} */ ($(window).width()) - 200) + "px";
        }
        if (updateHeight) {
            element.style.height = "1px";
            element.style.height = (12 + element.scrollHeight) + "px";
        }
    }

    /** @param {HTMLElement} element */
    function bracketAncestorCount(element) {
        // number of brackets in ancestors
        /** @type {HTMLElement[]} */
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

    /**
     * The alert for a finding that keeps a scope edit from being accepted
     * @param {Finding} finding
     */
    function problemMessage(finding) {
        const problem = /** @type {Record<string, () => string>} */ ({
            'quotes': () => 'number of ' + finding.quote + ' error',
            'round-brackets': () => '( or ) bracket error',
            'square-brackets': () => '[ or ] bracket error',
        })[finding.rule]();
        return problem + ': please fix before pressing Enter';
    }

    /**
     * The scope editor of a visualisation.
     * @param {ScopeEditorOptions} options
     * @returns {ScopeEditor}
     */
    function create({target, mayStart, asChecked, onConfirm, onCancel, onEditMode}) {
        // The width of the visualisation when the last edit started, for the size of the dynamic input
        /** @type {number | undefined} */
        let targetWidth;

        function enableHover() {
            /** @type {HTMLElement | null | undefined} */
            let elementForHover;
            $(target).find('.search-string div').mousemove(/** @this {HTMLElement} */ function () {
                if (elementForHover !== this) {
                    if ($(this).hasClass('hover')) {
                        return false;
                    }
                    makeEditScope(this);
                    elementForHover = this;
                }

                elementForHover = null;
                return false;
            });
        }

        // Determine edit scope: a bracketed part on its own, or else the part with its neighbours on both sides, up to
        // the nearest bracketed ones
        /** @param {HTMLElement} element */
        function makeEditScope(element) {
            $(target).find('div').removeClass('hover').off('mousedown');

            let part = $(element);
            if (part.parent().hasClass('square-brackets')) {
                part = part.parent();
            }
            const scope = part.hasClass('brackets') ? part
                : part.add(part.prevUntil('.brackets')).add(part.nextUntil('.brackets'));
            scope.addClass('hover').mousedown(hoverMouseDown);
        }

        /**
         * Start edit on mouse down method
         * @param {JQuery.TriggeredEvent} event
         */
        function hoverMouseDown(event) {
            event.preventDefault();
            start($(".hover"));
        }

        /**
         * The open dynamic input, or null. Also that of an empty item (item.js).
         * @returns {HTMLTextAreaElement | null}
         */
        function input() {
            return /** @type {HTMLTextAreaElement | null} */ (document.getElementById('dynamic-input'));
        }

        function isBlank() {
            const open = input();
            return Boolean(open && open.classList.contains('empty-query-input') && open.value.trim() === '');
        }

        /**
         * @param {JQuery} scope
         * @returns {boolean}
         */
        function start(scope) {
            if (!mayStart(scope)) {
                return false;
            }
            targetWidth = $(target).width();
            $(target).find('div').off('mousemove');

            const text = scope.text();
            scope.wrapAll("<div class='newInputTarget' />");
            const newInput = createInput(text);
            $(target).find('.newInputTarget').replaceWith(newInput);
            fitTextarea(newInput, true, targetWidth);
            newInput.focus();
            return true;
        }

        /**
         * @param {string} text
         * @returns {HTMLTextAreaElement}
         */
        function createInput(text) {
            const newInput = document.createElement('textarea');
            newInput.id = 'dynamic-input';
            newInput.className = 'dynamic-input';
            newInput.value = text;
            newInput.addEventListener('focusin', () => onEditMode(true));
            newInput.addEventListener('focusout', () => onEditMode(false));
            newInput.addEventListener('keydown', (event) => {
                if (event.key === 'Enter') {
                    confirm();
                }
            });
            newInput.addEventListener('keyup', () => fitTextarea(newInput, true, targetWidth));
            return newInput;
        }

        function confirm() {
            // Nothing to enter: no edit is open (Back or Forward can render the query while the EDITOR's
            // unfinished-edit dialog asks about one; found by Bombadil), or only an empty item's blank input.
            if (!input() || isBlank()) {
                return false;
            }
            const emptyItem = $("#dynamic-input").hasClass('empty-query-input');
            const dyText = /** @type {string} */ ($("#dynamic-input").val());
            $("#dynamic-input").val(dyText.replace(/\n/g, ' '));
            // As text, never as HTML: it can come from a shared link
            $("#dynamic-input").append($('<div id="entered-text">').text(" " + $("#dynamic-input").val() + " "));
            let str = $(target).text();

            // Only with the brackets and quotes right (core/rules/): the first that is wrong, in an alert
            const [problem] = MedsyntaxRules.structureFindings(asChecked(str));
            if (problem) {
                alert(problemMessage(problem));
                $("#entered-text").remove();
                return false;
            }

            str = str.replace(/  +/g, ' ');
            if (emptyItem) {
                str = str.trim(); // it is the whole query
            }
            onConfirm(str);
            return true;
        }

        $(target).mouseleave(() => $('.hover').removeClass('hover'));

        return {enableHover, start, confirm, cancel: onCancel, input, isBlank, createInput};
    }

    return {create, fitTextarea};
})();
