// The WORKSPACE's view: full (every button) or minimal (no button that changes the list), as data-view="minimal" on
// <html>. It is in the link as view=minimal; anything else is full, and workspace.js leaves view out of the link
// then. Loaded in the head, before anything is shown, so a minimal link never shows the buttons first. The switch's
// change handler is in workspace.js, because it needs the items.

const viewModes = ['full', 'minimal'];

function viewFromLink() {
    return new URLSearchParams(window.location.search).get('view') === 'minimal' ? 'minimal' : 'full';
}

let viewMode = viewFromLink();

function applyView() {
    if (viewMode === 'minimal') {
        document.documentElement.dataset.view = 'minimal';
    } else {
        delete document.documentElement.dataset.view;
    }
}

applyView();

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('input[name="view-mode"]').forEach((radio) => {
        radio.checked = radio.value === viewMode;
    });
});
