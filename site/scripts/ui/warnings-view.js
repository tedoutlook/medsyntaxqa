// The EDITOR's own warnings: one element per finding key of the syntax rules (core/rules/), #warning-<key>.
//
//   element(key)          the warning's element
//   hideAll()             no warnings
//   show(findings)        only the warnings of these findings
//   structureIsBroken()   whether a warning about brackets or quotes shows

/** @import {Finding} from '../core/rules/index.js' */

export const MedsyntaxWarningsView = (() => {
    const structureKeys = ['bracket-open', 'bracket-close', 'square-bracket-open', 'square-bracket-close', 'quotes'];
    const keys = [...structureKeys, 'double-or', 'double-and', 'misplaced-operator', 'ambiguous-and'];

    /**
     * The warning's element: every key in keys has one in the EDITOR.
     * @param {string} key
     * @returns {HTMLElement}
     */
    const element = (key) => /** @type {HTMLElement} */ (document.getElementById('warning-' + key));

    /** No warnings. */
    function hideAll() {
        keys.forEach((key) => {
            element(key).hidden = true;
        });
    }

    /**
     * Only the warnings of these findings.
     * @param {Finding[]} findings
     */
    function show(findings) {
        hideAll();
        findings.forEach((finding) => {
            element(finding.key).hidden = false;
        });
    }

    /** Whether a warning about brackets or quotes shows. */
    const structureIsBroken = () => structureKeys.some((key) => !element(key).hidden);

    return {element, hideAll, show, structureIsBroken};
})();
