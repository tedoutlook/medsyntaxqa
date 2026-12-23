// What the liveness properties of both Bombadil specs share: the view catches up, within generous bounds.
//
// Bombadil is for what hangs or never happens, not for how fast something is: it records its states only between its
// actions, sometimes seconds apart, it slows the page down itself (it intercepts every script to instrument it), and
// its replays don't repeat timing. So a failure here means "stuck", not "slow". How fast the waits are is measured in
// Playwright (playwright/timing.spec.ts), against budgets.
//
// Each bound is at least 5 times the worst duration of what it waits for, except where its comment says why not. The
// durations were measured by the pages themselves (infra/timing-marks.js) in single Bombadil runs (Bombadil 0.8.1,
// December 2026). Under fuzz, with 3 browsers at once, only item loads were measured (7 to 10 seconds, see
// itemReadyBound); fuzz runs with these bounds passed, without a violation of them.

import {always, eventually, extract, next} from '@antithesishq/bombadil';
import {openOldLinkName} from './generators.ts';

// After Back, Forward, Reload or opening an older link, the page is new: what the old page still had to do no longer
// counts.
export const lastActionNavigates = extract((state) => {
    const action = state.lastAction as string | {Custom?: {name: string}} | null;
    return typeof action === 'string' ? ['Back', 'Forward', 'Reload'].includes(action)
        : action?.Custom?.name === openOldLinkName;
});

// EDITOR: rendering a query took at most 12 ms, writing the link at most 202 ms (the app waits 200 ms): 15 times.
export const editorBound = 3;
// WORKSPACE: itemState and references reached an item in at most 130 ms, a database change in 9 ms: 38 times.
export const workspaceBound = 5;
// WORKSPACE: one load of an item ends: the item gets ready, or its card says it didn't load. Under fuzz, Bombadil's
// interception kept items loading for 7 to 10 seconds, so this is only 2.5 times; more gains nothing, because the
// WORKSPACE itself gives up on a load after 20 seconds (workspace/item-loading.js).
export const itemReadyBound = 25;

// From every state, condition holds within the bound (seconds), or a navigation comes first. The wait ends at a
// navigation: from the first state on the new page, a new wait starts. So the seconds in which Bombadil records no
// state while a page loads (up to 12 under fuzz) don't count against the page, and the bound stays small. A page
// that never loads leaves Bombadil without a state: that run errors.
// The bound is counted from the state after this one (next), not from this one: a state right after a navigation
// must not end its own wait. That gives the page the time to Bombadil's next state on top of the bound, usually
// under a second; a hang still fails, because the bound is far below a fuzz run's length.
export function catchesUp(condition: () => boolean, seconds: number) {
    return catchesUpWith(() => (condition() ? null : condition), seconds);
}

// The same, for a wait that depends on the state it starts in: pending() says, in each state, what is still to do,
// as a check that it is done (it can keep what this state holds), or null when nothing is.
export function catchesUpWith(pending: () => (() => boolean) | null, seconds: number) {
    return always(() => {
        const done = pending();
        return done === null
            || next(eventually(() => done() || lastActionNavigates.current).within(seconds, 'seconds'));
    });
}

// Once right, it stays right for a second, as long as what it should show stays the same (expected, as a string):
// no late message overwrites a newer view. Not a wait: the second is how long a late message has to show.
export function staysRight(right: () => boolean, expected: () => string) {
    return always(() => {
        if (!right()) {
            return true;
        }
        const was = expected();
        return always(() => expected() !== was || right()).within(1, 'seconds');
    });
}
