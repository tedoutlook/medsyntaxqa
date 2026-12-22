// Shared helpers for the EDITOR (site/index.html) tests. Not a spec file, so
// Playwright does not run it as tests.
import {expect, type Dialog, type FrameLocator, type Locator, type Page} from '@playwright/test';

/** The EDITOR's query text area. */
export const queryBox = (page: Page) => page.getByRole('textbox', {name: 'query', exact: true});

/** The rendered visualisation of the query. */
export const target = (page: Page) => page.locator('#medsyntax-target1');

/**
 * Type a query into the EDITOR and let it render. The EDITOR renders on
 * keyup/change/focusout, and fill() fires none of these, so blur afterwards.
 */
export async function enterQuery(page: Page, query: string) {
    await queryBox(page).fill(query);
    await queryBox(page).blur();
}

/**
 * Run `use` (the source of a function) with the exports of one of our modules, such as 'workspace/workspace.js', in a
 * page or an item. It is the module the page itself runs, not a second copy: a page has one per URL.
 */
export function withModule(page: Page | FrameLocator, module: string, use: string): Promise<any> {
    // As text: Playwright would turn an import() in a function into a require().
    return page.locator('html').evaluate((_, source) => (window as any).eval(source),
        `import('/scripts/${module}').then(${use})`);
}

/** The WORKSPACE's edit mode: a title, query box or scope edit has the focus. */
export const workspaceEditMode = (page: Page): Promise<boolean> =>
    withModule(page, 'workspace/workspace.js', '({editMode}) => editMode');

/** Collapse whitespace, for comparing queries where spacing is not significant. */
export const normalise = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Dismiss every alert the page shows and record its message. Alerts block the
 * page, so call this before any action that might raise one.
 */
export function captureAlerts(page: Page): string[] {
    const alerts: string[] = [];
    page.on('dialog', async (dialog) => {
        if (isRemovalPrompt(dialog)) {
            return; // answered by removalPrompts
        }
        alerts.push(dialog.message());
        await dialog.dismiss();
    });
    return alerts;
}

const isRemovalPrompt = (dialog: Dialog) => dialog.type() === 'confirm' && dialog.message().startsWith('Remove query');
const removals = new WeakMap<Page, {accept: boolean, messages: string[]}>();

/**
 * WORKSPACE: answers the confirmation of Remove (OK unless `accept` is set to false)
 * and keeps its messages. openWorkspace starts it.
 */
export function removalPrompts(page: Page) {
    let state = removals.get(page);
    if (!state) {
        const created = {accept: true, messages: [] as string[]};
        page.on('dialog', async (dialog) => {
            if (isRemovalPrompt(dialog)) {
                created.messages.push(dialog.message());
                await (created.accept ? dialog.accept() : dialog.dismiss());
            }
        });
        removals.set(page, created);
        state = created;
    }
    return state;
}

/** Ids of the syntax warnings that are currently visible. */
export async function visibleWarnings(page: Page): Promise<string[]> {
    return page.locator('.warning-medsyntax:visible').evaluateAll(
        (elements) => elements.map((element) => element.id));
}

/** Assert that exactly these warnings (ids, any order) are visible, and no others. */
export async function expectWarnings(page: Page, ids: string[]) {
    await expect.poll(async () => (await visibleWarnings(page)).sort()).toEqual([...ids].sort());
}

// ---------------------------------------------------------------------------
// WORKSPACE (site/workspace/index.html): a list of EDITOR items, each an iframe
// in an li.item. n is the position in the list, from 0 (not the item's id).

/** The WORKSPACE's list items, in order. */
export const workspaceItems = (page: Page) => page.locator('#item-list li.item');

/** Item n in the list (its card). */
export const workspaceItem = (page: Page, n: number) => workspaceItems(page).nth(n);

/** The EDITOR inside item n. */
export const itemFrame = (page: Page, n: number) => workspaceItem(page, n).frameLocator('iframe');

/** Item n's title field, in its card header. */
export const titleField = (page: Page, n: number) => workspaceItem(page, n).locator('.item-title');

/** Item n's query box. Hidden while the item shows only its visualisation. */
export const itemBox = (page: Page, n: number) => itemFrame(page, n).locator('#query-input1');

/** The messages and ready handlers of item n are done: it has its number and colour. */
async function waitForItem(page: Page, n: number) {
    await expect.poll(() => itemFrame(page, n).locator('html').getAttribute('style')).toContain('--item-color');
    await expect(itemFrame(page, n).locator('body')).toHaveClass(/ws-iframe-body/);
}

/** Wait until the WORKSPACE shows `count` items and each item's EDITOR has loaded. */
export async function waitForItems(page: Page, count: number) {
    await expect(workspaceItems(page)).toHaveCount(count);
    for (let n = 0; n < count; n++) {
        await waitForItem(page, n);
    }
}

/** Item n's input while it is empty: the input of a scope edit instead of its query box (item.js). */
export const emptyItemInput = (page: Page, n: number) =>
    itemFrame(page, n).locator('#dynamic-input.empty-query-input');

/** Whether Enter accepts this query in a scope edit: no unbalanced quotes or brackets (ui/scope-editor.js, core/rules/). */
async function scopeEditAccepts(page: Page, n: number, query: string) {
    return withModule(itemFrame(page, n), 'core/rules/index.js',
        `({MedsyntaxRules}) => MedsyntaxRules.structureFindings(${JSON.stringify(query)}).length === 0`);
}

/** Enter a query in empty item n's input, which must accept it, and let it render. */
async function enterInEmptyItem(page: Page, n: number, query: string) {
    // Click first, as a user would: while the WORKSPACE itself has the focus, Firefox ignores fill's
    // focus() inside an item, and the text goes nowhere.
    await emptyItemInput(page, n).click();
    await emptyItemInput(page, n).fill(query);
    await emptyItemInput(page, n).press('Enter');
    await expect(emptyItemInput(page, n)).toHaveCount(0);
}

/**
 * Show item n's query box and focus it. An empty item has no box (only its input), so it first gets the
 * query `x`, which the box then holds.
 */
export async function openItemBox(page: Page, n: number) {
    if (await emptyItemInput(page, n).isVisible()) {
        await enterInEmptyItem(page, n, 'x');
    }
    if (await itemBox(page, n).isVisible()) {
        await itemBox(page, n).focus();
    } else {
        const more = workspaceItem(page, n).locator('[data-part=more]');
        if (await more.isVisible()) {
            await more.click();
        }
        await workspaceItem(page, n).locator('[data-part=edit]').click();
    }
    await expect(itemBox(page, n)).toBeFocused();
}

/** Type a query into item n's EDITOR and let it render (see enterQuery). */
export async function enterItemQuery(page: Page, n: number, query: string) {
    // An empty item: its input, as a user would. A query it does not accept goes into the query box.
    if (await emptyItemInput(page, n).isVisible()) {
        if (query.trim() === '') {
            return;
        }
        if (await scopeEditAccepts(page, n, query)) {
            await enterInEmptyItem(page, n, query);
            return;
        }
    }
    await openItemBox(page, n);
    await itemBox(page, n).fill(query);
    await itemBox(page, n).blur();
}

/** Type a title into item n's field. */
export async function enterItemTitle(page: Page, n: number, title: string) {
    await titleField(page, n).fill(title);
}

/** The toggle of the WORKSPACE header's section "Links, colours, import/export & help". */
export const headerSectionToggle = (page: Page) =>
    page.getByRole('button', {name: 'Links, colours, import/export & help', exact: true});

/**
 * Open the WORKSPACE header's section "Links, colours, import/export & help" (the tool links, Colours, Export,
 * Import, Keyboard keys manual and Scope editor manual), if it isn't open yet. It stays open after a reload
 * (localStorage).
 */
export async function openHeaderSection(page: Page) {
    const toggle = headerSectionToggle(page);
    if (await toggle.getAttribute('aria-expanded') !== 'true') {
        await toggle.click();
    }
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/** Open a WORKSPACE with these items in its link, and wait for them. The link has the older form (the items in the
 *  query string), which the WORKSPACE then writes after its #. */
export async function openWorkspace(page: Page, items: {title?: string, query?: string}[]) {
    removalPrompts(page);
    await page.goto('/workspace/');
    await waitForItems(page, 1);
    const link = await page.evaluate((list) => {
        const lz = (window as any).LZString;
        const pack = lz.compressToEncodedURIComponent;
        return '?' + list.map(({title, query}, n) => String(n).padStart(9, '0') + 'iframequery='
            + pack(new URLSearchParams({querytitle: pack(title || ''), query: pack(query || '')}).toString())).join('&');
    }, items);
    await page.goto('/workspace/' + link);
    await waitForItems(page, items.length);
}

/**
 * The middle of an element in the WORKSPACE, for the mouse, once its place is final: every shown item fits its
 * content, and the element has not moved for a while. Items grow a moment after their query changes.
 */
export async function stableMiddle(page: Page, locator: Locator): Promise<{x: number, y: number}> {
    let last = '';
    let same = 0;
    await expect.poll(async () => {
        // An item that is loading (no body yet) does not fit yet.
        const fits = await page.evaluate(() => [...document.querySelectorAll<HTMLIFrameElement>('#item-list iframe')]
            .every((frame) => {
                const body = frame.contentDocument && frame.contentDocument.body;
                return !frame.offsetHeight
                    || Boolean(body) && Math.abs(frame.offsetHeight - body!.getBoundingClientRect().height) < 3;
            }));
        const box = JSON.stringify(await locator.boundingBox());
        same = fits && box === last ? same + 1 : 0;
        last = box;
        return same;
    }, {intervals: [50]}).toBeGreaterThanOrEqual(3);
    const box = (await locator.boundingBox())!;
    return {x: box.x + box.width / 2, y: box.y + box.height / 2};
}

/**
 * What the WORKSPACE link holds, read by the page's own infra/url-state.js (after the #, or in the query string of an
 * older link): each item's title and query, in order, the database (or null) and the view (or null).
 */
export function linkState(page: Page): Promise<{items: {title: string, query: string}[], database: string | null,
    view: string | null}> {
    return withModule(page, 'infra/url-state.js', `({MedsyntaxUrlState: U}) => {
        const state = U.readLink(location.search, location.hash);
        return {items: state.queryStrings.map((queryString) => ({title: U.param(queryString, 'querytitle'),
            query: U.param(queryString, 'query')})), database: state.database, view: state.view};
    }`);
}

/** The titles stored in the WORKSPACE link, in item order. */
export async function linkTitles(page: Page): Promise<string[]> {
    return (await linkState(page)).items.map(({title}) => title);
}

/**
 * Open the WORKSPACE's present link again, with these parameters (such as db or view) set or added after its #, and
 * wait for its n items. Opened as a new page: a change after the # alone does not load one.
 */
export async function reopenWithLinkParams(page: Page, params: Record<string, string>, n: number) {
    const url = new URL(page.url());
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    Object.entries(params).forEach(([name, value]) => hash.set(name, value));
    url.hash = hash.toString();
    await page.goto('about:blank');
    await page.goto(url.toString());
    await waitForItems(page, n);
}

/** The query shown in item n's EDITOR. */
export const itemQuery = (page: Page, n: number) => itemBox(page, n).inputValue();

/** The queries stored in the WORKSPACE link, in item order. */
export async function linkQueries(page: Page): Promise<string[]> {
    return (await linkState(page)).items.map(({query}) => query);
}

/** The dialog that asks about an unfinished scope edit before a button runs (EDITOR and WORKSPACE). */
export const unfinishedEditDialog = (page: Page) => page.locator('#unfinished-edit');

/**
 * Answers the dialog about an unfinished scope edit. With `text`, first checks
 * its message (for example 'Query C has an unfinished edit.').
 */
export async function answerUnfinishedEdit(page: Page, choice: 'Accept edit' | 'Discard edit' | 'Keep editing',
                                           text?: string) {
    const dialog = unfinishedEditDialog(page);
    await expect(dialog).toBeVisible();
    if (text) {
        await expect(dialog).toContainText(text);
    }
    await dialog.getByRole('button', {name: choice, exact: true}).click();
}
