// The WORKSPACE's view: cards ('full') or rows, one per query ('minimal'), as data-view="minimal" on <html>. Rows took
// the place of a minimal view without buttons (December 2026) and kept its name in the link, so links to it open in
// rows (product-development/WORKSPACE-COMPACT-LAYOUT.md). It is in the link as view=minimal, after the # (older links: in the query string; infra/url-state.js);
// anything else is cards, and workspace.js leaves view out of the link then. Loaded in the head, before anything is
// shown, so a link to rows never shows cards first. The switch's change handler is in workspace.js, because it
// needs the items.

const viewModes = ['full', 'minimal'];

/** @returns {'full' | 'minimal'} */
function viewFromLink() {
    const view = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('view')
        ?? new URLSearchParams(window.location.search).get('view');
    return view === 'minimal' ? 'minimal' : 'full';
}

/** @type {string} */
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
    /** @type {NodeListOf<HTMLInputElement>} */
    const radios = document.querySelectorAll('input[name="view-mode"]');
    radios.forEach((radio) => {
        radio.checked = radio.value === viewMode;
    });
});
