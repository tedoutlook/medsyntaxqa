// Copying to the clipboard, for the EDITOR's copy buttons. Uses only the elements passed in.
//
// copy(text, input, tooltip)   copies text through the (hidden) input, and says so in the button's tooltip

export const MedsyntaxClipboard = (() => {
    /**
     * Copy text through the (hidden) input, and say so in the button's tooltip.
     * @param {string} text
     * @param {HTMLInputElement} input
     * @param {HTMLElement} tooltip
     */
    function copy(text, input, tooltip) {
        input.value = text;
        input.select();
        input.setSelectionRange(0, 99999);
        navigator.clipboard.writeText(input.value);
        tooltip.textContent = 'Copied: ' + input.value; // as text: a query can hold HTML
    }

    return {copy};
})();
