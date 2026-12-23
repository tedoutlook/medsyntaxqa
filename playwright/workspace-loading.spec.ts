// @ts-check
import {test, expect, type Page} from './base-test';
import {emptyItemInput, itemFrame, openWorkspace, waitForItems, workspaceItem} from './helpers';

// The loading state of an item's card (site/scripts/workspace/item-loading.js): "Loading…" with a spinner once a
// load takes longer than 300 ms, and "This query didn't load." with a reload button when it doesn't load (after the
// retries, after 20 seconds, or when its page is gone). An item with a query shows it as plain text in the cover, at
// once, so it never shows an empty query box.

const loading = (page: Page, n: number) => workspaceItem(page, n).getByText('Loading…');
const failed = (page: Page, n: number) => workspaceItem(page, n).getByText("This query didn't load.");
const reloadButton = (page: Page, n: number) =>
    workspaceItem(page, n).getByRole('button', {name: 'Reload page', exact: true});
const cover = (page: Page, n: number) => workspaceItem(page, n).locator('.item-loading');
const coverQuery = (page: Page, n: number) => workspaceItem(page, n).locator('.item-loading-query');

// A WORKSPACE link with these queries, made in the empty page before the test opens it, so no item has loaded yet.
async function workspaceLinkWith(page: Page, queries: string[]) {
    await page.addScriptTag({path: 'site/scripts/third-party/lzstring.js'});
    return page.evaluate((list) => {
        const pack = (window as any).LZString.compressToEncodedURIComponent;
        return '/workspace/?' + list.map((query, n) => String(n).padStart(9, '0') + 'iframequery='
            + pack(new URLSearchParams({query: pack(query)}).toString())).join('&');
    }, queries);
}

// The clock stands still from before the page opens: the 300 ms wait for "Loading…" ends only with runFor.
async function holdClock(page: Page) {
    await page.clock.install({time: new Date('2026-01-01T00:00:00')});
    await page.clock.pauseAt(new Date('2026-01-01T00:00:10'));
}

// Holds every load of an item's page until release() is called. Unlike a held module, its page is requested again on
// every load: WebKit can keep a module in memory and not ask for it again.
async function holdItemPage(page: Page) {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(/\/index\.html\?ws=/, async (route) => {
        await held;
        await route.continue().catch(() => {}); // the page is gone
    });
    return release;
}

// Holds every request for the EDITOR's editor.js until release() is called.
async function holdEditorScript(page: Page) {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/scripts/editor/editor.js', async (route) => {
        await held;
        await route.continue();
    });
    return release;
}

test.describe('WORKSPACE item loading', () => {
    test('shows nothing for a load that is fast', async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
        await expect(workspaceItem(page, 0).locator('.item-loading')).toBeHidden();
    });

    test('shows Loading… while a load takes long, and then the item', async ({page}) => {
        const release = await holdEditorScript(page);
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        await expect(loading(page, 0)).toBeVisible();
        // The card keeps its height, that of a clear item (78px, workspace/style.css): the iframe is under it.
        const box = await workspaceItem(page, 0).locator('.item-editor').boundingBox();
        expect(Math.abs(box!.height - 78)).toBeLessThan(3);
        release();
        await waitForItems(page, 1);
        await expect(loading(page, 0)).toBeHidden();
        expect(Math.abs((await workspaceItem(page, 0).locator('.item-editor').boundingBox())!.height - 78)).toBeLessThan(3);
        await expect(failed(page, 0)).toBeHidden();
    });

    test('shows Loading… when an item loads again, here after moving it', async ({page}) => {
        await openWorkspace(page, [{query: 'heart'}, {query: 'lung'}]);
        const release = await holdItemPage(page);
        await workspaceItem(page, 0).getByRole('button', {name: 'Move down query 1', exact: true}).click();
        await expect(loading(page, 1)).toBeVisible();
        await expect(loading(page, 0)).toBeHidden();
        release();
        await waitForItems(page, 2);
        await expect(loading(page, 1)).toBeHidden();
    });

    test('says it did not load after the retries, and reloads the WORKSPACE', async ({page}) => {
        await page.route('**/scripts/editor/editor.js', (route) => route.abort());
        await page.goto('/workspace/');
        await expect(failed(page, 0)).toBeVisible();
        await expect(loading(page, 0)).toBeHidden();
        await page.unroute('**/scripts/editor/editor.js');
        await reloadButton(page, 0).click();
        await waitForItems(page, 1);
        await expect(failed(page, 0)).toBeHidden();
        await expect(emptyItemInput(page, 0)).toBeVisible();
    });

    test('says it did not load after 20 seconds, until it does', async ({page}) => {
        await page.clock.install();
        const release = await holdEditorScript(page);
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        await expect(loading(page, 0)).toBeVisible();
        await page.clock.fastForward(20000);
        await expect(failed(page, 0)).toBeVisible();
        await expect(loading(page, 0)).toBeHidden();
        release();
        await waitForItems(page, 1);
        await expect(failed(page, 0)).toBeHidden();
        await expect(emptyItemInput(page, 0)).toBeVisible();
    });

    test('says it did not load when its page is gone, besides the notice at the top', async ({page}) => {
        await page.route(/\/index\.html\?ws=/, (route) => route.fulfill({status: 404, body: 'Not found'}));
        await page.goto('/workspace/');
        await expect(failed(page, 0)).toBeVisible();
        await expect(page.locator('#reload-notice')).toBeVisible();
    });

    test('the spinner stands still with reduced motion', async ({page}) => {
        await page.emulateMedia({reducedMotion: 'reduce'});
        const release = await holdEditorScript(page);
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        await expect(loading(page, 0)).toBeVisible();
        const spinner = workspaceItem(page, 0).locator('.spinner');
        expect(await spinner.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
        release();
    });

    test('an item with a query shows it at once, without a spinner; Loading… joins after 300 ms', async ({page}) => {
        const link = await workspaceLinkWith(page, ['heart OR lung']);
        await holdClock(page);
        const release = await holdEditorScript(page);
        await page.goto(link, {waitUntil: 'domcontentloaded'});
        await expect(coverQuery(page, 0)).toHaveText('heart OR lung');
        // Not read out: the card's buttons and the item carry the query once it is ready.
        await expect(coverQuery(page, 0)).toHaveAttribute('aria-hidden', 'true');
        await expect(loading(page, 0)).toBeHidden();
        await page.clock.runFor(300);
        await expect(loading(page, 0)).toBeVisible();
        await expect(coverQuery(page, 0)).toHaveText('heart OR lung');
        await page.clock.resume();
        release();
        await waitForItems(page, 1);
        await expect(cover(page, 0)).toBeHidden();
        await expect(itemFrame(page, 0).locator('#medsyntax-target1 .term')).toHaveCount(2);
    });

    test('the query in the cover is text, not HTML', async ({page}) => {
        const link = await workspaceLinkWith(page, ['heart <b>lung</b>']);
        const release = await holdEditorScript(page);
        await page.goto(link, {waitUntil: 'domcontentloaded'});
        await expect(coverQuery(page, 0)).toHaveText('heart <b>lung</b>');
        await expect(coverQuery(page, 0).locator('b')).toHaveCount(0);
        release();
    });

    test('says it did not load with the query under it', async ({page}) => {
        const link = await workspaceLinkWith(page, ['heart OR lung']);
        await page.route('**/scripts/editor/editor.js', (route) => route.abort());
        await page.goto(link);
        await expect(failed(page, 0)).toBeVisible();
        await expect(coverQuery(page, 0)).toHaveText('heart OR lung');
    });

    test('an empty item gets no cover in the first 300 ms', async ({page}) => {
        await holdClock(page);
        const release = await holdEditorScript(page);
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        await expect(workspaceItem(page, 0)).toBeVisible();
        await page.clock.runFor(299);
        await expect(cover(page, 0)).toBeHidden();
        await page.clock.runFor(1);
        await expect(loading(page, 0)).toBeVisible();
        await expect(coverQuery(page, 0)).toBeHidden();
        await page.clock.resume();
        release();
    });

    test('a long query is cut off, and the cover keeps the height of the card', async ({page}) => {
        const long = Array.from({length: 200}, (_, n) => `"term ${n}"[tiab]`).join(' OR ');
        const link = await workspaceLinkWith(page, [long]);
        const release = await holdEditorScript(page);
        await page.goto(link, {waitUntil: 'domcontentloaded'});
        await expect(loading(page, 0)).toBeVisible();
        const sizes = await workspaceItem(page, 0).evaluate((item) => ({
            cover: item.querySelector('.item-loading')!.getBoundingClientRect().height,
            frame: item.querySelector('iframe')!.getBoundingClientRect().height,
            query: item.querySelector('.item-loading-query')!.scrollHeight,
            scrolls: getComputedStyle(item.querySelector('.item-loading')!).overflowY,
        }));
        expect(sizes.cover).toBe(sizes.frame);
        expect(sizes.query).toBeGreaterThan(sizes.cover);
        expect(sizes.scrolls).toBe('hidden');
        release();
    });

    // Back can restore the WORKSPACE from the back/forward cache as it was, with an item that was loading: its page
    // can be there while its load event never reaches the WORKSPACE, and its 20 seconds counted on in the cache.
    // Playwright's browsers keep no pages in that cache, so the test drops the item's load event and sends the
    // pageshow of a restored page itself.
    test('an item that loaded while the page was in the back/forward cache is ready after it', async ({page}) => {
        await page.clock.install();
        await page.goto(await workspaceLinkWith(page, ['alpha', 'beta']));
        await waitForItems(page, 2);
        await page.evaluate(() => document.addEventListener('load', (event) => {
            if (event.target instanceof HTMLIFrameElement) {
                event.stopImmediatePropagation();
            }
        }, true));
        await workspaceItem(page, 0).getByRole('button', {name: 'Move down query 1', exact: true}).click();
        await expect(itemFrame(page, 1).locator('body.ws-iframe-body')).toBeAttached();
        await expect(cover(page, 1)).toBeVisible();

        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true})));
        await expect(cover(page, 1)).toBeHidden();
        await page.clock.fastForward(20000);
        await expect(failed(page, 1)).toBeHidden();
        await expect(itemFrame(page, 1).locator('#query-input1')).toHaveValue('alpha');
    });
});
