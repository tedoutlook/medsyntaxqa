// The WORKSPACE's colours: the choice (system, light, dark or greyscale) and the theme it gives (light, dark or
// greyscale), as data-theme on <html>. Loaded in the head, before anything is shown.

const colorModeKey = 'medsyntaxqa-color-mode';
/** @type {Array<string | null>} */
const colorModes = ['system', 'light', 'dark', 'greyscale'];
const defaultColorMode = 'light';
const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)');

/** @returns {string} */
function storedColorMode() {
    try {
        const stored = localStorage.getItem(colorModeKey);
        return colorModes.includes(stored) ? /** @type {string} */ (stored) : defaultColorMode;
    } catch (error) { // storage is blocked
        return defaultColorMode;
    }
}

let colorMode = storedColorMode();

/**
 * The theme of the colour choice: light, dark or greyscale.
 * @returns {string}
 */
function currentTheme() {
    if (colorMode === 'system') {
        return systemIsDark.matches ? 'dark' : 'light';
    }
    return colorMode;
}

function applyTheme() {
    const theme = currentTheme();
    if (document.documentElement.dataset.theme !== theme) {
        document.documentElement.dataset.theme = theme;
        document.dispatchEvent(new CustomEvent('medsyntax:theme'));
    }
}

/** @param {string} mode */
function setColorMode(mode) {
    colorMode = mode;
    try {
        localStorage.setItem(colorModeKey, mode);
    } catch (error) {
        // storage is blocked: the choice lasts until the page closes
    }
    applyTheme();
}

applyTheme();
systemIsDark.addEventListener('change', applyTheme);

document.addEventListener('DOMContentLoaded', () => {
    const colorModeChoice = /** @type {HTMLSelectElement} */ (document.getElementById('color-mode'));
    colorModeChoice.value = colorMode;
    colorModeChoice.addEventListener('change', () => setColorMode(colorModeChoice.value));
});
