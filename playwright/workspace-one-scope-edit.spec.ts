// @ts-check
import {test, expect, type Page} from './base-test';
import {
    answerUnfinishedEdit, captureAlerts, emptyItemInput, itemFrame, itemQuery, linkQueries, openWorkspace,
    unfinishedEditDialog,
} from './helpers';

// Only one scope edit is open at a time in the WORKSPACE. An item that starts one (a click on a scope, Enter in
// its tree, or the focus in the input of an empty item) while another item has one open waits: the dialog of
// workspace/unfinished-edit.js asks about the open one first. Its edit starts once that one is accepted or
// discarded; Keep editing goes back to the open one (scopeEditMayStart and resumeScopeEdit, item-keyboard.js).

const A = {title: 'A', query: 'aa OR bb'};
const B = {title: 'B', query: '(cc OR dd) AND ee'};
const C = {title: 'C', query: ''};

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
const visual = (page: Page, n: number) => itemFrame(page, n).locator('#medsyntax-target1 #search-string');
const dynamicInput = (page: Page, n: number) => itemFrame(page, n).locator('#dynamic-input');
const scopeEditOpen = (page: Page, n: number) => itemFrame(page, n).locator('#dynamic-input:not(.empty-query-input)');

/** Hover and click the first term of item n, as a user starts a scope edit with the mouse. */
async function clickTerm(page: Page, n: number) {
    const term = visual(page, n).locator('.term').first();
    await term.hover();
    await term.click();
}

async function startEdit(page: Page, n: number) {
    await clickTerm(page, n);
    await expect(dynamicInput(page, n)).toBeFocused();
}

test.describe('WORKSPACE: one scope edit at a time', () => {
    test.beforeEach(async ({page}) => {
        await openWorkspace(page, [A, B, C]);
    });

    test('a click on a scope in another item asks first; Discard opens the new edit', async ({page}) => {
        await startEdit(page, 0);
        await dynamicInput(page, 0).fill('zz');
        await clickTerm(page, 1);
        await expect(unfinishedEditDialog(page)).toBeVisible();
        await expect(scopeEditOpen(page, 1)).toHaveCount(0);
        await answerUnfinishedEdit(page, 'Discard edit', 'Query A has an unfinished edit.');

        await expect(dynamicInput(page, 0)).toHaveCount(0);
        expect(await itemQuery(page, 0)).toBe(A.query);
        await expect(dynamicInput(page, 1)).toBeFocused();
        expect(tidy(await dynamicInput(page, 1).inputValue())).toContain('cc');
        expect((await linkQueries(page)).map(tidy)).toEqual([A.query, B.query, '']);
    });

    test('Accept confirms the open edit, then opens the new one', async ({page}) => {
        await startEdit(page, 0);
        await dynamicInput(page, 0).fill('zz');
        await clickTerm(page, 1);
        await answerUnfinishedEdit(page, 'Accept edit', 'Query A has an unfinished edit.');

        await expect(dynamicInput(page, 0)).toHaveCount(0);
        await expect.poll(async () => (await linkQueries(page)).map(tidy)).toEqual(['zz', B.query, '']);
        await expect(dynamicInput(page, 1)).toBeFocused();
    });

    for (const how of ['Keep editing', 'Escape'] as const) {
        test(`${how} goes back to the open edit, and the new one does not start`, async ({page}) => {
            await startEdit(page, 0);
            await dynamicInput(page, 0).fill('zz');
            await clickTerm(page, 1);
            if (how === 'Escape') {
                await expect(unfinishedEditDialog(page)).toBeVisible();
                await page.keyboard.press('Escape');
            } else {
                await answerUnfinishedEdit(page, how);
            }
            await expect(unfinishedEditDialog(page)).toBeHidden();
            await expect(dynamicInput(page, 0)).toBeFocused();
            await expect(dynamicInput(page, 0)).toHaveValue('zz');
            await expect(scopeEditOpen(page, 1)).toHaveCount(0);

            // It asks again next time.
            await clickTerm(page, 1);
            await answerUnfinishedEdit(page, 'Discard edit', 'Query A has an unfinished edit.');
            await expect(dynamicInput(page, 1)).toBeFocused();
        });
    }

    test('an edit that can\'t be accepted alerts and stays open; the new one does not start', async ({page}) => {
        const alerts = captureAlerts(page);
        await startEdit(page, 0);
        await dynamicInput(page, 0).fill('(zz');
        await clickTerm(page, 1);
        await answerUnfinishedEdit(page, 'Accept edit');
        await expect.poll(() => alerts.length).toBe(1);
        await expect(dynamicInput(page, 0)).toBeFocused();
        await expect(dynamicInput(page, 0)).toHaveValue('(zz');
        await expect(scopeEditOpen(page, 1)).toHaveCount(0);
        expect((await linkQueries(page)).map(tidy)).toEqual([A.query, B.query, '']);
    });

    test('Enter in another item\'s tree asks first; Discard edits its whole query', async ({page}) => {
        await startEdit(page, 0);
        await dynamicInput(page, 0).fill('zz');
        const top = itemFrame(page, 1).locator('[role=treeitem][aria-level="1"]');
        await top.focus();
        await expect(top).toBeFocused();
        await page.keyboard.press('Enter');
        await answerUnfinishedEdit(page, 'Discard edit', 'Query A has an unfinished edit.');

        await expect(dynamicInput(page, 0)).toHaveCount(0);
        await expect(dynamicInput(page, 1)).toBeFocused();
        // Trimmed, as an edit started with the keyboard always is
        await expect(dynamicInput(page, 1)).toHaveValue(B.query);
    });

    test('the input of an empty item asks first; Discard puts the focus in it', async ({page}) => {
        await startEdit(page, 0);
        await dynamicInput(page, 0).fill('zz');
        await emptyItemInput(page, 2).click();
        await answerUnfinishedEdit(page, 'Discard edit', 'Query A has an unfinished edit.');

        await expect(dynamicInput(page, 0)).toHaveCount(0);
        await expect(emptyItemInput(page, 2)).toBeFocused();
        await page.keyboard.type('kidney');
        await page.keyboard.press('Enter');
        await expect.poll(async () => (await linkQueries(page)).map(tidy)).toEqual([A.query, B.query, 'kidney']);
    });

    test('text typed in an empty item is an open edit; a blank empty item is not', async ({page}) => {
        // Blank: nothing to ask about.
        await emptyItemInput(page, 2).click();
        await startEdit(page, 0);
        await expect(unfinishedEditDialog(page)).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(dynamicInput(page, 0)).toHaveCount(0);

        await emptyItemInput(page, 2).click();
        await page.keyboard.type('kidney');
        await clickTerm(page, 0);
        await answerUnfinishedEdit(page, 'Discard edit', 'Query C has an unfinished edit.');
        await expect(emptyItemInput(page, 2)).toHaveValue('');
        await expect(dynamicInput(page, 0)).toBeFocused();
    });

    test('a new edit in the same item, after the first is closed, does not ask', async ({page}) => {
        await startEdit(page, 1);
        await page.keyboard.press('Escape');
        await expect(dynamicInput(page, 1)).toHaveCount(0);
        await startEdit(page, 1);
        await expect(unfinishedEditDialog(page)).toBeHidden();
    });
});
