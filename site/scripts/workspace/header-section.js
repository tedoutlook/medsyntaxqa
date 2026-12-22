// The WORKSPACE's header section "Links, colours, import/export & help" (product-development/WORKSPACE-HEADER-SECTION.md):
// open or collapsed, as data-header-section="open" on <html>, and the two help disclosures in it, each remembered in
// the browser. Loaded in the head, before anything is shown, so a remembered open section never shows collapsed first
// and the list doesn't jump down. Escape inside the open section collapses it.

const headerSectionKey = 'medsyntaxqa-header-section';
// The help disclosures in the section, by class: their own storage keys.
const headerHelpKeys = {'keys-help': 'medsyntaxqa-header-keys', 'scope-manual': 'medsyntaxqa-header-scope-manual'};

/**
 * @param {string} key
 * @returns {boolean}
 */
function storedOpen(key) {
    try {
        return localStorage.getItem(key) === 'open';
    } catch (error) { // storage is blocked
        return false;
    }
}

/**
 * @param {string} key
 * @param {boolean} open
 */
function storeOpen(key, open) {
    try {
        localStorage.setItem(key, open ? 'open' : 'closed');
    } catch (error) {
        // storage is blocked: the state lasts until the page closes
    }
}

/** @param {boolean} open */
function applyHeaderSection(open) {
    if (open) {
        document.documentElement.dataset.headerSection = 'open';
    } else {
        delete document.documentElement.dataset.headerSection;
    }
    const toggle = document.getElementById('header-section-toggle');
    if (toggle) {
        toggle.setAttribute('aria-expanded', String(open));
    }
}

function headerSectionIsOpen() {
    return document.documentElement.dataset.headerSection === 'open';
}

/** @param {boolean} open */
function setHeaderSection(open) {
    storeOpen(headerSectionKey, open);
    applyHeaderSection(open);
}

applyHeaderSection(storedOpen(headerSectionKey));

document.addEventListener('DOMContentLoaded', () => {
    // Both in the WORKSPACE's page, which has been parsed now.
    const toggle = /** @type {HTMLElement} */ (document.getElementById('header-section-toggle'));
    const content = /** @type {HTMLElement} */ (document.getElementById('header-section-content'));
    applyHeaderSection(headerSectionIsOpen());
    toggle.addEventListener('click', () => setHeaderSection(!headerSectionIsOpen()));

    // Escape inside the open section: collapse it, focus on the toggle. The open list of the Colours dropdown is drawn
    // by the browser, and takes its own Escape; a keydown that something else already handled is left alone.
    content.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || !headerSectionIsOpen()) {
            return;
        }
        event.preventDefault();
        setHeaderSection(false);
        toggle.focus();
    });

    Object.entries(headerHelpKeys).forEach(([className, key]) => {
        const details = /** @type {HTMLDetailsElement} */ (content.querySelector('details.' + className));
        details.open = storedOpen(key);
        details.addEventListener('toggle', () => storeOpen(key, details.open));
    });
});
