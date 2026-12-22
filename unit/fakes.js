// The fakes of the unit tests as the types the code under test asks for: a test hands it a window (or a host) made
// by hand, with only what that code uses. For the type check only (npm run typecheck): each function returns what it
// gets.

/** @import {EditorHost} from '../site/scripts/hosts/standalone-host.js' */

/**
 * A fake window as a window.
 * @param {object} fake
 * @returns {Window & typeof globalThis}
 */
export const asWindow = (fake) => /** @type {Window & typeof globalThis} */ (fake);

/**
 * A fake host of the EDITOR (hosts/) as a host.
 * @param {object} fake
 * @returns {EditorHost}
 */
export const asHost = (fake) => /** @type {EditorHost} */ (fake);
