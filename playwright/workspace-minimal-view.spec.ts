// @ts-check
import {test, expect, type Page} from './base-test';
import {
    answerUnfinishedEdit, emptyItemInput, enterItemQuery, itemFrame, itemQuery, linkQueries, linkTitles, openItemBox,
    openWorkspace, queryBox, titleField, unfinishedEditDialog, waitForItems, workspaceItem, workspaceItems,
} from './helpers';

// The WORKSPACE's minimal view (product-development/workspace-minimal-view.md): a View switch, Full or Minimal, in
// the header. Minimal has no button that changes the list; queries and titles stay editable. view=minimal in the link.

const A = {title: 'A', query: 'heart OR lung'};
const B = {title: 'B', query: 'kidney AND renal'};
const C = {title: 'C', query: '"young child" OR infant'};

const viewRadio = (page: Page, name: 'Full' | 'Minimal') => page.getByRole('radio', {name, exact: true});
const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
const visual = (page: Page, n: number) => itemFrame(page, n).locator('#medsyntax-target1');
const linkView = (page: Page) => page.evaluate(() => new URLSearchParams(location.search).get('view'));

/** Every button that changes the list is shown (full) or gone (minimal), also for keyboard and screen readers. */
async function expectListButtons(page: Page, shown: boolean) {
    for (const name of ['+ Add query at the top', 'Collapse query 1', 'Move down query 1', 'Duplicate query 1',
        'Edit query A', 'Copy query A', 'Clear query A', '+ Add query after 1', 'Remove query 1']) {
        await expect(button(page, name)).toHaveCount(shown ? 1 : 0);
    }
}

async function startScopeEdit(page: Page, n: number) {
    const term = visual(page, n).locator('.term').first();
    await term.hover();
    await term.click();
    await expect(itemFrame(page, n).locator('#dynamic-input')).toBeVisible();
}

test.describe('the view switch', () => {
    test.beforeEach(async ({page}) => {
        await openWorkspace(page, [A, B, C]);
    });

    test('Minimal hides the buttons that change the list, Full brings them back', async ({page}) => {
        await expect(viewRadio(page, 'Full')).toBeChecked();
        await expectListButtons(page, true);
        expect(await linkView(page)).toBeNull();

        await viewRadio(page, 'Minimal').check();
        await expectListButtons(page, false);
        await expect(viewRadio(page, 'Minimal')).toBeFocused();
        await expect.poll(() => linkView(page)).toBe('minimal');
        // The rest of the header stays.
        await expect(page.getByLabel('Database', {exact: true})).toBeVisible();
        await expect(page.getByRole('button', {name: 'Links, colours & help', exact: true})).toBeVisible();
        // Tab: a card's title, then its item, then the next title.
        await titleField(page, 0).focus();
        await page.keyboard.press('Tab');
        await expect(workspaceItem(page, 0).locator('iframe')).toBeFocused();

        await viewRadio(page, 'Full').check();
        await expectListButtons(page, true);
        await expect.poll(() => linkView(page)).toBeNull();
        expect(page.url()).not.toContain('view=');
    });

    test('switching reloads no item and keeps what was typed', async ({page}) => {
        await page.evaluate(() => {
            (window as any).itemLoads = 0;
            document.querySelectorAll('#item-list iframe').forEach((frame) => frame.addEventListener('load', () => {
                (window as any).itemLoads++;
            }));
        });
        await openItemBox(page, 2);
        await page.keyboard.press('End');
        await page.keyboard.type(' OR toddler');
        await viewRadio(page, 'Minimal').check();
        await viewRadio(page, 'Full').check();
        await expect.poll(() => linkQueries(page)).toEqual([A.query, B.query, C.query + ' OR toddler']);
        expect(await itemQuery(page, 2)).toBe(C.query + ' OR toddler');
        expect(await page.evaluate(() => (window as any).itemLoads)).toBe(0);
    });

    test('queries and titles stay editable in minimal, also after a reload', async ({page}) => {
        await viewRadio(page, 'Minimal').check();
        await titleField(page, 1).fill('B2');
        // Without Edit query: select the item and edit its whole query as a scope (KEY-10).
        await titleField(page, 0).focus();
        await page.keyboard.press('Escape');
        await expect(itemFrame(page, 0).locator('[role=treeitem]:focus')).toHaveCount(1);
        await page.keyboard.press('Enter');
        const input = itemFrame(page, 0).locator('#dynamic-input');
        await expect(input).toBeFocused();
        await input.fill('brain');
        await input.press('Enter');
        // A whole-query scope edit keeps a space on each side, as it does in full.
        await expect.poll(async () => (await linkQueries(page)).map((query) => query.trim()))
            .toEqual(['brain', B.query, C.query]);
        expect(await linkTitles(page)).toEqual(['A', 'B2', 'C']);
        await page.reload();
        await waitForItems(page, 3);
        await expect(viewRadio(page, 'Minimal')).toBeChecked();
        await expectListButtons(page, false);
        await expect(titleField(page, 1)).toHaveValue('B2');
        await expect(visual(page, 0)).toHaveText('brain');
    });

    test('minimal expands collapsed items, for good', async ({page}) => {
        await button(page, 'Collapse query 1').click();
        await button(page, 'Collapse query 2').click();
        await expect(workspaceItem(page, 1).locator('iframe')).toBeHidden();
        await viewRadio(page, 'Minimal').check();
        for (const n of [0, 1]) {
            await expect(workspaceItem(page, n).locator('iframe')).toBeVisible();
        }
        await viewRadio(page, 'Full').check();
        await expect(button(page, 'Collapse query 1')).toHaveAttribute('aria-expanded', 'true');
        await expect(workspaceItem(page, 1).locator('iframe')).toBeVisible();
    });

    test('minimal ends a pending Undo', async ({page}) => {
        await button(page, 'Remove query 2').click();
        await expect(button(page, 'Undo')).toBeVisible();
        await viewRadio(page, 'Minimal').check();
        await expect(button(page, 'Undo')).toHaveCount(0);
        await viewRadio(page, 'Full').check();
        await expect(button(page, 'Undo')).toBeHidden();
        await expect(workspaceItems(page)).toHaveCount(2);
    });

    test('an open scope edit is settled first, in both directions', async ({page}) => {
        await startScopeEdit(page, 2);
        await viewRadio(page, 'Minimal').click();
        await answerUnfinishedEdit(page, 'Keep editing', 'Query C has an unfinished edit.');
        await expect(viewRadio(page, 'Full')).toBeChecked();
        await expectListButtons(page, true);
        await expect(itemFrame(page, 2).locator('#dynamic-input')).toBeFocused();
        expect(await linkView(page)).toBeNull();

        await viewRadio(page, 'Minimal').click();
        await answerUnfinishedEdit(page, 'Accept edit');
        await expect(viewRadio(page, 'Minimal')).toBeChecked();
        await expectListButtons(page, false);
        await expect.poll(() => linkView(page)).toBe('minimal');

        await startScopeEdit(page, 0);
        await viewRadio(page, 'Full').click();
        await answerUnfinishedEdit(page, 'Discard edit', 'Query A has an unfinished edit.');
        await expect(viewRadio(page, 'Full')).toBeChecked();
        await expectListButtons(page, true);
        await expect(visual(page, 0)).toHaveText(A.query);
    });

    test('an arrow key in the switch waits for an open scope edit too', async ({page}) => {
        await viewRadio(page, 'Full').focus();
        await startScopeEdit(page, 1);
        await viewRadio(page, 'Full').focus();
        await page.keyboard.press('ArrowRight');
        await answerUnfinishedEdit(page, 'Keep editing');
        await expect(viewRadio(page, 'Full')).toBeChecked();
        await expect(unfinishedEditDialog(page)).toBeHidden();
        await expectListButtons(page, true);
    });

    test('switching adds nothing to the browser history', async ({page}) => {
        const length = await page.evaluate(() => history.length);
        for (const name of ['Minimal', 'Full', 'Minimal'] as const) {
            await viewRadio(page, name).check();
        }
        expect(await page.evaluate(() => history.length)).toBe(length);
    });

    test('references and their chips work in minimal', async ({page}) => {
        await enterItemQuery(page, 2, '#1 OR bb');
        await viewRadio(page, 'Minimal').check();
        await expect(itemFrame(page, 2).locator('.item-ref[data-key="1"]').first()).toBeAttached();
    });

    test('keyboard navigation works in minimal', async ({page}) => {
        await viewRadio(page, 'Minimal').check();
        // The iframe has the focus at once, its tree only after the WORKSPACE's focusItem message; Alt+Down is
        // handled on the tree (onTreeKey, item-keyboard.js), so wait for that.
        await page.keyboard.press('2');
        await expect(workspaceItem(page, 1).locator('iframe')).toBeFocused();
        await expect(itemFrame(page, 1).locator('[role=treeitem][aria-level="1"]')).toBeFocused();
        await page.keyboard.press('Alt+ArrowDown');
        await expect(workspaceItem(page, 2).locator('iframe')).toBeFocused();
        await expect(itemFrame(page, 2).locator('[role=treeitem][aria-level="1"]')).toBeFocused();
    });

    test('nothing scrolls sideways at 375px, in either view', async ({page}) => {
        await page.setViewportSize({width: 375, height: 800});
        for (const name of ['Minimal', 'Full'] as const) {
            await viewRadio(page, name).check();
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
        }
    });
});

test.describe('the link', () => {
    test('a link without view opens in full, and stays without it', async ({page}) => {
        await openWorkspace(page, [A, B]);
        await page.goto(page.url() + '&db=pubmed');
        await waitForItems(page, 2);
        await expect(viewRadio(page, 'Full')).toBeChecked();
        await expectListButtons(page, true);
        expect(await linkTitles(page)).toEqual(['A', 'B']);
        expect(await linkQueries(page)).toEqual([A.query, B.query]);
        await expect(page.getByLabel('Database', {exact: true})).toHaveValue('pubmed');
        await titleField(page, 0).fill('A2');
        await expect.poll(() => linkTitles(page)).toEqual(['A2', 'B']);
        expect(await linkView(page)).toBeNull();
    });

    test('view=minimal opens a clear WORKSPACE in minimal, with an input and no example buttons', async ({page}) => {
        await page.goto('/workspace/?view=minimal');
        await waitForItems(page, 1);
        await expect(viewRadio(page, 'Minimal')).toBeChecked();
        await expect(button(page, 'Show example')).toHaveCount(0);
        await expect(button(page, 'Show a multiline search example')).toHaveCount(0);
        await expect(button(page, '+ Add query at the top')).toHaveCount(0);
        await expect(emptyItemInput(page, 0)).toBeVisible();
        await enterItemQuery(page, 0, 'kidney');
        await expect.poll(() => linkQueries(page)).toEqual(['kidney']);
        expect(await linkView(page)).toBe('minimal');
    });

    for (const value of ['', 'foo', 'Minimal']) {
        test(`view=${value} opens in full and leaves the link`, async ({page}) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await openWorkspace(page, [A]);
            await page.goto(page.url() + '&view=' + value);
            await waitForItems(page, 1);
            await expect(viewRadio(page, 'Full')).toBeChecked();
            await expectListButtons(page, true);
            await expect.poll(() => linkView(page)).toBeNull();
            expect(errors).toEqual([]);
        });
    }
});

test('an EDITOR opened directly ignores view', async ({page}) => {
    await page.goto('/index.html?view=minimal');
    await expect(page.locator('html')).not.toHaveAttribute('data-view');
    await expect(page.getByRole('radio', {name: 'Minimal', exact: true})).toHaveCount(0);
    await expect(queryBox(page)).toBeVisible();
});
