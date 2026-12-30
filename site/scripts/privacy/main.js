// The privacy page's entry module: the opt-out of the counting (infra/usage.js). The page itself is not counted.

import {MedsyntaxUsage} from '../infra/usage.js';

const optOut = /** @type {HTMLInputElement} */ (document.getElementById('opt-out'));
const status = /** @type {HTMLElement} */ (document.getElementById('opt-out-status'));

function showChoice() {
    optOut.checked = MedsyntaxUsage.isOptedOut(window);
    if (!MedsyntaxUsage.isMeasured(window)) {
        status.textContent = 'Visits to this address are never counted.'; // a local server, another copy, or it is off
    } else if (MedsyntaxUsage.browserRefuses(window)) {
        status.textContent = 'Your browser asks sites not to track you, so your visits are not counted.';
    } else {
        status.textContent = optOut.checked ? 'Your visits to this address are not counted.'
            : 'Your visits to this address are counted.';
    }
}

optOut.addEventListener('change', () => {
    const kept = MedsyntaxUsage.setOptedOut(window, optOut.checked);
    showChoice();
    if (!kept) {
        status.textContent = 'Your browser doesn\'t let this page keep your choice. '
            + 'Turning on Do Not Track or Global Privacy Control in your browser also works.';
    }
});
// Changed in another tab, or a page that comes back from the browser's memory
window.addEventListener('storage', showChoice);
window.addEventListener('pageshow', showChoice);
showChoice();
optOut.disabled = false;
