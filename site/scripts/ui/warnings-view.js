// The EDITOR's own warnings: one element per finding key of the syntax rules (core/rules/), #warning-<key>.
//
//   element(key)          the warning's element
//   hideAll()             no warnings
//   show(findings)        only the warnings of these findings
//   structureIsBroken()   whether a warning about brackets or quotes shows

export const MedsyntaxWarningsView = (() => {
    const structureKeys = ['bracket-open', 'bracket-close', 'square-bracket-open', 'square-bracket-close', 'quotes'];
    const keys = [...structureKeys, 'double-or', 'double-and', 'misplaced-operator', 'ambiguous-and'];

    const element = (key) => document.getElementById('warning-' + key);

    function hideAll() {
        keys.forEach((key) => {
            element(key).hidden = true;
        });
    }

    function show(findings) {
        hideAll();
        findings.forEach((finding) => {
            element(finding.key).hidden = false;
        });
    }

    const structureIsBroken = () => structureKeys.some((key) => !element(key).hidden);

    return {element, hideAll, show, structureIsBroken};
})();
