// Copying to the clipboard, for the EDITOR's copy buttons. Uses only the elements passed in. Loaded by the EDITOR
// before editor.js.
//
// copy(text, input, tooltip)   copies text through the (hidden) input, and says so in the button's tooltip

const MedsyntaxClipboard = (() => {
    function copy(text, input, tooltip) {
        input.value = text;
        input.select();
        input.setSelectionRange(0, 99999);
        navigator.clipboard.writeText(input.value);
        tooltip.textContent = 'Copied: ' + input.value; // as text: a query can hold HTML
    }

    return {copy};
})();
