// @ts-check
import {test, expect, type Page} from './base-test';
import {
    emptyItemInput, enterItemQuery, itemBox, itemFrame, itemQuery, linkQueries, openHeaderSection, openItemBox, openWorkspace, waitForItems, workspaceItem,
    workspaceItems, workspaceEditMode, withModule,
} from './helpers';

// WORKSPACE (site/workspace/index.html): a list of EDITOR items, each an iframe of
// ../index.html?ws=<id>#<its query string>. The whole list is kept after the # of the WORKSPACE link, as
// items=<every item's query string in one JSON array, compressed with LZString> (site/scripts/infra/url-state.js;
// older link formats: links-compatibility.spec.ts).
// More about its UX: workspace-ux.spec.ts. Keyboard: workspace-keyboard.spec.ts.

const query1 = '(heart OR cardiac) AND lung';
const query2 = 'stroke NOT child*';
const query3 = '"myocardial infarction"[Mesh]';

const removeButton = (page: Page, n: number) => page.getByRole('button', {name: `Remove query ${n + 1}`, exact: true});
const addButton = (page: Page, n: number) => page.getByRole('button', {name: `+ Add query after ${n + 1}`, exact: true});
const topAddButton = (page: Page) => page.getByRole('button', {name: '+ Add query at the top'});

test.describe('WORKSPACE', () => {
    test.beforeEach(async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
    });

    test('loads its scripts without errors', async ({page}) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const response = await page.goto('/workspace/');
        expect(response?.status()).toBe(200);
        await expect(page).toHaveTitle('MedSyntaxMulti');
        await waitForItems(page, 1);
        expect(errors).toEqual([]);
    });

    test('the header shows the animated scope editor manual below the keyboard keys manual', async ({page}) => {
        await openHeaderSection(page);
        const keys = page.locator('summary', {hasText: 'Keyboard keys manual'});
        const manual = page.locator('summary', {hasText: 'Scope editor manual'});
        const animation = page.locator('.scope-manual img');
        await expect(manual).toBeVisible();
        // One below the other, aligned on the left.
        const keysBox = (await keys.boundingBox())!;
        const manualBox = (await manual.boundingBox())!;
        expect(manualBox.y).toBeGreaterThanOrEqual(keysBox.y + keysBox.height);
        expect(Math.abs(manualBox.x - keysBox.x)).toBeLessThan(1);
        await expect(animation).toBeHidden();

        await manual.click();
        await expect(animation).toBeVisible();
        await expect(animation).toHaveAttribute('src', '../medsyntax_demo_1.gif');
        await expect.poll(() => animation.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(917);
        await manual.click();
        await expect(animation).toBeHidden();
    });

    test('starts with one clear item, in its link too', async ({page}) => {
        await expect(workspaceItem(page, 0).locator('iframe')).toHaveAttribute('src', '../index.html?ws=0#');
        await expect(removeButton(page, 0)).toBeDisabled();
        await expect(addButton(page, 0)).toBeVisible();
        await expect(topAddButton(page)).toBeVisible();
        expect(await itemQuery(page, 0)).toBe('');
        expect(await linkQueries(page)).toEqual(['']);
    });

    test('each item is an embedded EDITOR', async ({page}) => {
        await addButton(page, 0).click();
        await waitForItems(page, 2);
        for (let n = 0; n < 2; n++) {
            const frame = itemFrame(page, n);
            await expect(frame.locator('body')).toHaveClass(/ws-iframe-body/);
            await expect(frame.getByRole('button', {name: 'menu'})).toBeHidden();
            await expect(emptyItemInput(page, n)).toBeVisible();
        }
    });

    test('a query typed in an item is stored in the WORKSPACE link', async ({page}) => {
        await addButton(page, 0).click();
        await waitForItems(page, 2);
        await enterItemQuery(page, 1, query1);

        await expect.poll(() => linkQueries(page)).toEqual(['', query1]);
        await expect(itemFrame(page, 1).locator('#medsyntax-target1 .brackets')).toHaveCount(1);
    });

    test('focusing an empty item\'s input puts the WORKSPACE in edit mode', async ({page}) => {
        const editMode = () => workspaceEditMode(page);
        expect(await editMode()).toBe(false);

        await emptyItemInput(page, 0).focus();
        await expect.poll(editMode).toBe(true);

        await emptyItemInput(page, 0).blur();
        await expect.poll(editMode).toBe(false);
    });

    test('Add inserts an empty item after that item and keeps the other queries', async ({page}) => {
        await openWorkspace(page, [{query: query1}, {query: query2}]);
        await addButton(page, 0).click();
        await waitForItems(page, 3);

        expect(await itemQuery(page, 0)).toBe(query1);
        expect(await itemQuery(page, 1)).toBe('');
        expect(await itemQuery(page, 2)).toBe(query2);
        await expect.poll(() => linkQueries(page)).toEqual([query1, '', query2]);
    });

    test('the top Add inserts an empty item first', async ({page}) => {
        await openWorkspace(page, [{query: query1}]);
        await topAddButton(page).click();
        await waitForItems(page, 2);

        expect(await itemQuery(page, 0)).toBe('');
        expect(await itemQuery(page, 1)).toBe(query1);
        await expect.poll(() => linkQueries(page)).toEqual(['', query1]);
    });

    test('Remove deletes that item and keeps the other queries in order', async ({page}) => {
        await openWorkspace(page, [{query: query1}, {query: query2}, {query: query3}]);
        await removeButton(page, 0).click();
        await expect(workspaceItems(page)).toHaveCount(2);

        expect(await itemQuery(page, 0)).toBe(query2);
        expect(await itemQuery(page, 1)).toBe(query3);
        // No key is left behind for the old third item.
        await expect.poll(() => linkQueries(page)).toEqual([query2, query3]);
    });

    test('removing every item leaves one clear item', async ({page}) => {
        await openWorkspace(page, [{query: query1}, {query: query2}]);
        await removeButton(page, 0).click();
        await removeButton(page, 0).click();
        await waitForItems(page, 1);
        expect(await itemQuery(page, 0)).toBe('');
        await expect.poll(() => linkQueries(page)).toEqual(['']);
        await expect(removeButton(page, 0)).toBeDisabled();
    });

    test('reloading the link restores every item\'s query', async ({page}) => {
        await addButton(page, 0).click();
        await waitForItems(page, 2);
        await addButton(page, 1).click();
        await waitForItems(page, 3);
        await enterItemQuery(page, 0, query1);
        await enterItemQuery(page, 1, query2);
        await enterItemQuery(page, 2, query3);
        await expect.poll(() => linkQueries(page)).toEqual([query1, query2, query3]);

        await page.reload();
        await waitForItems(page, 3);

        expect(await itemQuery(page, 0)).toBe(query1);
        expect(await itemQuery(page, 1)).toBe(query2);
        expect(await itemQuery(page, 2)).toBe(query3);
        await expect(itemFrame(page, 0).locator('#medsyntax-target1 .brackets')).toHaveCount(1);
        await expect(itemFrame(page, 2).locator('#medsyntax-target1 .quote-term')).toHaveCount(1);
    });

    test('an item fits its content, also when iframe-resizer misses a change', async ({page}) => {
        const height = () => workspaceItem(page, 0).locator('iframe').evaluate((frame: any) => frame.offsetHeight);
        const content = () => itemFrame(page, 0).locator('body').evaluate((body) => body.offsetHeight);
        const fits = async () => Math.abs(await height() - await content()) < 3;
        await expect.poll(fits).toBe(true);
        // It ignores changes while the page is hidden.
        await page.evaluate(() => Object.defineProperty(document, 'hidden', {configurable: true, get: () => true}));
        for (const padding of ['300px', '8px']) {
            await itemFrame(page, 0).locator('body').evaluate((body, value) => { body.style.paddingBottom = value; }, padding);
            await page.waitForTimeout(300);
            expect(await fits()).toBe(true);
        }
        // Too tall, and then something happens in the item.
        await workspaceItem(page, 0).locator('iframe').evaluate((frame: any) => { frame.style.height = '600px'; });
        await itemFrame(page, 0).locator('body').evaluate((body) => { body.style.paddingBottom = '9px'; });
        await expect.poll(fits).toBe(true);
    });

    test('items fill the width of the viewport, also when zoomed out', async ({page}) => {
        // 3200px is what a 1920px window shows at 60% zoom. Only the 16px gutters stay free.
        await page.setViewportSize({width: 3200, height: 1800});
        const widths = () => page.evaluate(() => {
            const item = document.querySelector('#item-list > li')!;
            return {
                page: document.documentElement.clientWidth,
                item: item.getBoundingClientRect().width,
                frame: item.querySelector('iframe')!.getBoundingClientRect().width,
                editor: item.querySelector('iframe')!.parentElement!.getBoundingClientRect().width,
            };
        });
        await expect.poll(async () => {
            const {page: width, item} = await widths();
            return Math.abs(item - (width - 32));
        }).toBeLessThanOrEqual(1);
        const {frame, editor} = await widths();
        expect(Math.abs(frame - editor)).toBeLessThanOrEqual(1);
    });

    test('each item is sized to its content and grows with it', async ({page}) => {
        // iframe-resizer sets each iframe's height from its EDITOR's page height.
        const sizes = () => page.evaluate(() => [...document.querySelectorAll('#item-list iframe')].map((frame) => ({
            frame: (frame as HTMLIFrameElement).getBoundingClientRect().height,
            content: (frame as HTMLIFrameElement).contentDocument!.body.offsetHeight,
        })));
        const fits = async () => (await sizes()).every(({frame, content}) => Math.abs(frame - content) <= 40);

        await expect.poll(fits).toBe(true);
        const before = (await sizes())[0].frame;

        await openItemBox(page, 0);
        await itemBox(page, 0).fill('heart) AND (lung');
        await itemBox(page, 0).press('End');

        await expect.poll(async () => (await sizes())[0].frame).toBeGreaterThan(before);
        await expect.poll(fits).toBe(true);
    });


});

// The work-in-progress warning (scripts/workspace/wip-notice.js): a modal dialog, once per tab.
test.describe('WORKSPACE work-in-progress warning', () => {
    test.use({wipNotice: 'unseen'});

    const notice = (page: Page) => page.getByRole('dialog', {name: 'Work in progress'});
    const okButton = (page: Page) => notice(page).getByRole('button', {name: 'I understand'});

    test('shows on the first load, with the focus on its button', async ({page}) => {
        await page.goto('/workspace/');
        await expect(notice(page)).toBeVisible();
        await expect(notice(page)).toContainText('experimental work in progress (v0.2)');
        await expect(notice(page)).toContainText('links you share now may not open in later versions');
        await expect(okButton(page)).toBeFocused();
        // modal: the page behind it is inert
        expect(await page.evaluate(() => document.querySelector('#wip-notice')!.matches(':modal'))).toBe(true);
    });

    test('I understand closes it, and it stays closed in this tab but shows in a new one', async ({page, context}) => {
        await page.goto('/workspace/');
        await okButton(page).click();
        await expect(notice(page)).toBeHidden();
        await page.reload();
        await waitForItems(page, 1);
        await expect(notice(page)).toBeHidden();

        const newTab = await context.newPage();
        await newTab.goto('/workspace/');
        await expect(notice(newTab)).toBeVisible();
    });

    test('Escape closes it, and it stays closed', async ({page}) => {
        await page.goto('/workspace/');
        await expect(okButton(page)).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(notice(page)).toBeHidden();
        await page.reload();
        await waitForItems(page, 1);
        await expect(notice(page)).toBeHidden();
    });

    test('a number key does not select a query behind it', async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
        await expect(okButton(page)).toBeFocused();
        await page.keyboard.press('1');
        await expect(notice(page)).toBeVisible();
        await expect(okButton(page)).toBeFocused();
        // workspace.js keeps a typed number for a second after it selected that item
        expect(await withModule(page, 'workspace/workspace.js', '({typedNumber}) => typedNumber')).toBe('');
    });

    test('the header button opens it again', async ({page}) => {
        await page.goto('/workspace/');
        await okButton(page).click();
        await expect(notice(page)).toBeHidden();
        await page.getByRole('button', {name: 'v0.2 · work in progress'}).click();
        await expect(notice(page)).toBeVisible();
        await expect(okButton(page)).toBeFocused();
    });

    test('links to the GitHub issues in a new tab, reachable with the keyboard', async ({page, browserName}) => {
        await page.goto('/workspace/');
        const link = notice(page).getByRole('link', {name: 'Report an issue on GitHub'});
        await expect(link).toHaveAttribute('href', 'https://github.com/tedoutlook/medsyntaxqa/issues');
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', /noopener/);
        await expect(okButton(page)).toBeFocused();
        // Like Safari by default, WebKit skips links with Tab; Option+Tab reaches them.
        await page.keyboard.press(browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
        await expect(link).toBeFocused();
    });
});

// WebKit can stop loading an item's scripts during quick changes; the WORKSPACE then loads the item again. Here the
// test stops one: the first request for editor.js waits, and then fails. Without it, none of its modules run.
test.describe('WORKSPACE item without its scripts', () => {
    async function breakFirstLoad(page: Page) {
        let release = () => {};
        const held = new Promise<void>((resolve) => { release = resolve; });
        let first = true;
        await page.route('**/scripts/editor/editor.js', async (route) => {
            if (!first) {
                await route.continue();
                return;
            }
            first = false;
            await held;
            await route.abort();
        });
        return release;
    }

    test('loads again at once, and keeps what was typed in it', async ({page}) => {
        const release = await breakFirstLoad(page);
        // The item holds up the WORKSPACE's load event.
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        // Its query box is there, but editor.js is not.
        await expect(itemBox(page, 0)).toBeVisible();
        await itemBox(page, 0).fill(query1);
        const broken = Date.now();
        release();
        await waitForItems(page, 1);
        expect(Date.now() - broken).toBeLessThan(1000);
        await expect(itemFrame(page, 0).locator('#medsyntax-target1 .brackets')).toHaveCount(1);
        expect(await itemQuery(page, 0)).toBe(query1);
        await expect.poll(() => linkQueries(page)).toEqual([query1]);
    });

    test('loads again at most three times', async ({page}) => {
        await page.route('**/scripts/editor/editor.js', (route) => route.abort());
        // Firefox asks for a script twice: count the loads of the item.
        let loads = 0;
        page.on('request', (request) => {
            if (request.resourceType() === 'document' && request.url().includes('/index.html?ws=')) {
                loads++;
            }
        });
        await page.goto('/workspace/');
        await expect.poll(() => loads).toBe(4);
        await page.waitForTimeout(1000);
        expect(loads).toBe(4);
        await expect(itemBox(page, 0)).toBeVisible();
    });
});
