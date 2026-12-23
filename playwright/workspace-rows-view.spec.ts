// @ts-check
import {test, expect, type Locator, type Page} from './base-test';
import {
    answerUnfinishedEdit, emptyItemInput, enterItemQuery, itemFrame, itemQuery, linkQueries, linkTitles, openItemBox,
    openWorkspace, queryBox, titleField, unfinishedEditDialog, waitForItems, workspaceItem, workspaceItems,
    linkState, reopenWithLinkParams,
} from './helpers';

// The WORKSPACE's rows view (product-development/WORKSPACE-COMPACT-LAYOUT.md): a View switch, Cards or Rows, in the
// header. In rows a query is one row: number and title with the buttons under them, and the query beside them. It took
// the place of the minimal view, so it is view=minimal in the link.

const A = {title: 'A', query: 'heart OR lung'};
const B = {title: 'B', query: 'kidney AND renal'};
const C = {title: 'C', query: '"young child" OR infant'};

const viewRadio = (page: Page, name: 'Cards' | 'Rows') => page.getByRole('radio', {name, exact: true});
const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
const visual = (page: Page, n: number) => itemFrame(page, n).locator('#medsyntax-target1');
const linkView = async (page: Page) => (await linkState(page)).view;

const box = async (locator: Locator) => (await locator.boundingBox())!;
const editor = (page: Page, n: number) => workspaceItem(page, n).locator('.item-editor');

/** Rows: the query is beside the title. Cards: below it. Every card button shows in both. */
async function expectView(page: Page, view: 'Cards' | 'Rows') {
    await expect(viewRadio(page, view)).toBeChecked();
    const title = await box(titleField(page, 0));
    const query = await box(editor(page, 0));
    if (view === 'Rows') {
        expect(query.x).toBeGreaterThanOrEqual(title.x + title.width);
        expect(Math.abs(query.y - title.y)).toBeLessThan(5);
    } else {
        expect(query.y).toBeGreaterThanOrEqual(title.y + title.height);
        expect(query.x).toBeLessThan(title.x);
    }
    await expect(button(page, '+ Add query at the top')).toBeVisible();
    await expect(workspaceItem(page, 0).locator('.actions .btn:visible')).toHaveCount(9);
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

    test('Rows puts the query beside its title and buttons, Cards below them', async ({page, browserName}) => {
        await expect(viewRadio(page, 'Cards')).toBeChecked();
        await expectView(page, 'Cards');
        expect(await linkView(page)).toBeNull();

        await viewRadio(page, 'Rows').check();
        await expectView(page, 'Rows');
        await expect(viewRadio(page, 'Rows')).toBeFocused();
        await expect.poll(() => linkView(page)).toBe('minimal');
        // The rest of the header stays.
        await expect(page.getByLabel('Database', {exact: true})).toBeVisible();
        await expect(page.getByRole('button', {name: 'Links, colours, import/export & help', exact: true})).toBeVisible();
        // The Tab order is that of the cards: the title, the buttons, the item. WebKit on macOS, like Safari, reaches
        // buttons with Option+Tab only.
        await titleField(page, 0).focus();
        await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
        await expect(button(page, 'Collapse query 1')).toBeFocused();
        await button(page, 'Remove query 1').focus();
        await page.keyboard.press('Tab');
        await expect(workspaceItem(page, 0).locator('iframe')).toBeFocused();

        await viewRadio(page, 'Cards').check();
        await expectView(page, 'Cards');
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
        await viewRadio(page, 'Rows').check();
        await viewRadio(page, 'Cards').check();
        await expect.poll(() => linkQueries(page)).toEqual([A.query, B.query, C.query + ' OR toddler']);
        expect(await itemQuery(page, 2)).toBe(C.query + ' OR toddler');
        expect(await page.evaluate(() => (window as any).itemLoads)).toBe(0);
    });

    test('queries and titles can be edited in rows, also after a reload', async ({page}) => {
        await viewRadio(page, 'Rows').check();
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
        // A whole-query scope edit keeps a space on each side, as it does in cards.
        await expect.poll(async () => (await linkQueries(page)).map((query) => query.trim()))
            .toEqual(['brain', B.query, C.query]);
        expect(await linkTitles(page)).toEqual(['A', 'B2', 'C']);
        await page.reload();
        await waitForItems(page, 3);
        await expect(viewRadio(page, 'Rows')).toBeChecked();
        await expectView(page, 'Rows');
        await expect(titleField(page, 1)).toHaveValue('B2');
        await expect(visual(page, 0)).toHaveText('brain');
    });

    test('the buttons work in rows, and Undo and collapsed items survive a change of view', async ({page}) => {
        await viewRadio(page, 'Rows').check();
        await button(page, 'Move down query 1').click();
        await waitForItems(page, 3);
        await expect.poll(() => linkTitles(page)).toEqual(['B', 'A', 'C']);
        await button(page, 'Remove query 2').click();
        await expect.poll(() => linkTitles(page)).toEqual(['B', 'C']);
        await button(page, 'Collapse query 1').click();
        const iframe = workspaceItem(page, 0).locator('iframe');
        await expect(iframe).toBeHidden();
        await expect(titleField(page, 0)).toBeVisible();
        for (const view of ['Cards', 'Rows'] as const) {
            await viewRadio(page, view).check();
            await expect(iframe).toBeHidden();
            await expect(button(page, 'Undo')).toBeVisible();
        }
        await button(page, 'Undo').click();
        await waitForItems(page, 3);
        await expect.poll(() => linkTitles(page)).toEqual(['B', 'A', 'C']);
        await button(page, 'Expand query 1').click();
        await expect(iframe).toBeVisible();
        await expectView(page, 'Rows');
    });

    test('an open scope edit is settled first, in both directions', async ({page}) => {
        await startScopeEdit(page, 2);
        await viewRadio(page, 'Rows').click();
        await answerUnfinishedEdit(page, 'Keep editing', 'Query C has an unfinished edit.');
        await expect(viewRadio(page, 'Cards')).toBeChecked();
        await expectView(page, 'Cards');
        await expect(itemFrame(page, 2).locator('#dynamic-input')).toBeFocused();
        expect(await linkView(page)).toBeNull();

        await viewRadio(page, 'Rows').click();
        await answerUnfinishedEdit(page, 'Accept edit');
        await expect(viewRadio(page, 'Rows')).toBeChecked();
        await expectView(page, 'Rows');
        await expect.poll(() => linkView(page)).toBe('minimal');

        await startScopeEdit(page, 0);
        await viewRadio(page, 'Cards').click();
        await answerUnfinishedEdit(page, 'Discard edit', 'Query A has an unfinished edit.');
        await expect(viewRadio(page, 'Cards')).toBeChecked();
        await expectView(page, 'Cards');
        await expect(visual(page, 0)).toHaveText(A.query);
    });

    test('an arrow key in the switch waits for an open scope edit too', async ({page}) => {
        await viewRadio(page, 'Cards').focus();
        await startScopeEdit(page, 1);
        await viewRadio(page, 'Cards').focus();
        await page.keyboard.press('ArrowRight');
        await answerUnfinishedEdit(page, 'Keep editing');
        await expect(viewRadio(page, 'Cards')).toBeChecked();
        await expect(unfinishedEditDialog(page)).toBeHidden();
        await expectView(page, 'Cards');
    });

    test('switching adds nothing to the browser history', async ({page}) => {
        const length = await page.evaluate(() => history.length);
        for (const name of ['Rows', 'Cards', 'Rows'] as const) {
            await viewRadio(page, name).check();
        }
        expect(await page.evaluate(() => history.length)).toBe(length);
    });

    test('references and their chips work in rows', async ({page}) => {
        await enterItemQuery(page, 2, '#1 OR bb');
        await viewRadio(page, 'Rows').check();
        await expect(itemFrame(page, 2).locator('.item-ref[data-key="1"]').first()).toBeAttached();
    });

    test('keyboard navigation works in rows', async ({page}) => {
        await viewRadio(page, 'Rows').check();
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
        for (const name of ['Rows', 'Cards'] as const) {
            await viewRadio(page, name).check();
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
        }
    });
});

const longTitle = 'Effect of early mobilisation after stroke on walking, compared with usual care';

test.describe('the rows', () => {
    test.beforeEach(async ({page}) => {
        await page.setViewportSize({width: 1366, height: 900});
        await openWorkspace(page, [A, {title: longTitle, query: '#1 OR bb'},
            {title: 'Long', query: Array.from({length: 60}, (_, n) => 'word' + n).join(' OR ')},
            {title: 'Warning', query: '(heart OR lung'}, {title: 'Empty', query: ''}]);
        await viewRadio(page, 'Rows').check();
    });

    test('the columns line up, and all buttons are on one line under the title', async ({page}) => {
        const first = {title: await box(titleField(page, 0)), query: await box(editor(page, 0))};
        for (let n = 0; n < 5; n++) {
            const title = await box(titleField(page, n));
            const query = await box(editor(page, n));
            expect([title.x, title.width, query.x, query.width])
                .toEqual([first.title.x, first.title.width, first.query.x, first.query.width]);
            expect(Math.abs(query.y - title.y)).toBeLessThan(5);
            const shown = workspaceItem(page, n).locator('.actions .btn:visible');
            await expect(shown).toHaveCount(n === 1 ? 10 : 9); // Copy full query
            for (const one of await shown.all()) {
                const place = await box(one);
                // Firefox can measure a fraction of a pixel more (24.0000076).
                expect(place.width).toBeCloseTo(24, 2);
                expect(place.height).toBeCloseTo(24, 2);
                expect(place.y).toBeGreaterThanOrEqual(title.y + title.height);
                expect(place.y).toBe((await box(shown.first())).y);
                expect(place.x + place.width).toBeLessThanOrEqual(query.x);
            }
        }
        // A row with a one-line query and title
        await expect.poll(async () => (await box(workspaceItem(page, 0).locator('.card'))).height).toBeLessThanOrEqual(62);
        // The warning and the query box are in the query column, with the item.
        await expect(itemFrame(page, 3).locator('.warning-medsyntax:visible')).toHaveCount(1);
    });

    test('below 800px the query is below the title and buttons', async ({page}) => {
        for (const [width, beside] of [[800, true], [799, false], [375, false]] as const) {
            await page.setViewportSize({width, height: 900});
            const buttons = await box(workspaceItem(page, 1).locator('.actions'));
            const query = await box(editor(page, 1));
            expect(query.x >= buttons.x + buttons.width).toBe(beside);
            expect(query.y >= buttons.y + buttons.height).toBe(!beside);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
    });

    test('a collapsed row has its buttons next to the title, where the queries start, and is one line high', async ({page}) => {
        await titleField(page, 1).fill('Short');
        const actions = workspaceItem(page, 1).locator('.actions .btn:visible');
        const card = workspaceItem(page, 1).locator('.card');
        const boxes = () => actions.evaluateAll((all) => all.map((one) => {
            const {x, y} = one.getBoundingClientRect();
            return {x, y};
        }));
        for (const width of [800, 1366, 1920]) {
            await page.setViewportSize({width, height: 900});
            const title = await box(titleField(page, 1));
            const open = await box(card);
            // With the keyboard: a click focuses no button in WebKit on macOS, like Safari.
            await button(page, 'Collapse query 2').focus();
            await page.keyboard.press('Enter');
            await expect(button(page, 'Expand query 2')).toBeFocused();
            const collapsed = await box(titleField(page, 1));
            expect(collapsed.width).toBeCloseTo(title.width, 1);
            expect(collapsed.x).toBe(title.x);
            const all = await boxes();
            expect(all.every(({y}) => Math.abs(y - collapsed.y) < 1)).toBe(true);
            // At the frame of the query above it
            const frame = (await visual(page, 0).boundingBox())!;
            expect(Math.abs(all[0].x - frame.x)).toBeLessThanOrEqual(1);
            expect(all.length).toBe(5); // Expand, Move up, Move down, Add, Remove (workspace-ux.spec.ts)
            expect((await box(card)).height).toBeLessThan(36);
            await button(page, 'Expand query 2').click();
            expect((await box(card)).height).toBe(open.height);
            expect((await boxes())[0].y).toBeGreaterThan(title.y + title.height);
        }
        // A long title still wraps, and the buttons stay on its first line.
        await titleField(page, 1).fill(longTitle);
        await button(page, 'Collapse query 2').click();
        const long = await box(titleField(page, 1));
        expect(long.height).toBeGreaterThan(40);
        expect(Math.abs((await boxes())[0].y - long.y)).toBeLessThan(1);
        // Narrower than 800px they are below the title, as in an open row.
        await page.setViewportSize({width: 799, height: 900});
        expect((await boxes())[0].y).toBeGreaterThan(long.y + 24);
    });

    test('the tooltips are below the buttons in rows, so they never cover the title, and above them in cards', async ({page}) => {
        // Where the tooltip and its arrow start and end, from the top of the button.
        const tip = (part: string) => workspaceItem(page, 0).locator(`[data-part=${part}]`).evaluate((element) =>
            ['::after', '::before'].map((pseudo) => {
                const style = getComputedStyle(element, pseudo);
                return {visible: style.visibility === 'visible', top: parseFloat(style.top), bottom: parseFloat(style.bottom)};
            }));
        for (const [view, side, other] of [['Rows', 'top', 'bottom'], ['Cards', 'bottom', 'top']] as const) {
            await viewRadio(page, view).check();
            for (const part of ['collapse', 'edit', 'remove']) {
                await workspaceItem(page, 0).locator(`[data-part=${part}]`).hover();
                const [text, arrow] = await tip(part);
                expect([text.visible, arrow.visible]).toEqual([true, true]);
                expect(text[side]).toBeGreaterThan(24);
                expect(text[other]).toBeLessThan(0);
                expect(arrow[side]).toBeGreaterThan(15);
            }
        }
    });

    test('the tooltips of the first and last button stay on the page', async ({page}) => {
        for (const part of ['collapse', 'remove']) {
            const one = workspaceItem(page, 0).locator(`[data-part=${part}]`);
            await one.hover();
            const left = await one.evaluate((element) => {
                const {width, right} = getComputedStyle(element, '::after');
                const rect = element.getBoundingClientRect();
                return right === '0px' ? rect.right - parseFloat(width) : rect.left + (rect.width - parseFloat(width)) / 2;
            });
            expect(left).toBeGreaterThanOrEqual(0);
        }
    });
});

// A browser without CSS field-sizing gets the height from a script (fitTitle in workspace.js): both, in every browser.
for (const byScript of [false, true]) {
    test.describe('titles in rows' + (byScript ? ', without CSS field-sizing' : ''), () => {
        test.beforeEach(async ({page}) => {
            if (byScript) {
                await page.addInitScript(() => {
                    const supports = CSS.supports.bind(CSS);
                    CSS.supports = (...args: string[]) => args[0] !== 'field-sizing' && (supports as any)(...args);
                });
            }
            await page.setViewportSize({width: 1366, height: 900});
            await openWorkspace(page, [A, B]);
            if (byScript) {
                await page.addStyleTag({content: '.item-title { field-sizing: fixed !important; }'});
            }
            await viewRadio(page, 'Rows').check();
        });

        test('a long title makes its field higher, never wider, and shows in full', async ({page}) => {
            const field = titleField(page, 0);
            const short = await box(field);
            const cutOff = () => field.evaluate((element) => element.scrollHeight - element.clientHeight);
            let height = short.height;
            for (const title of [longTitle, longTitle + ' ' + longTitle, 'x'.repeat(200)]) {
                await field.fill(title);
                const now = await box(field);
                expect(now.width).toBe(short.width);
                expect(now.height).toBeGreaterThan(short.height + 15);
                expect(await cutOff()).toBeLessThanOrEqual(0);
                height = now.height;
                const collapse = await box(button(page, 'Collapse query 1'));
                expect(collapse.y).toBeGreaterThanOrEqual(now.y + now.height);
            }
            // Wider, and in cards: fewer lines, and one line.
            await page.setViewportSize({width: 799, height: 900});
            await expect.poll(async () => (await box(field)).height).toBeLessThan(height);
            expect(await cutOff()).toBeLessThanOrEqual(0);
            await viewRadio(page, 'Cards').check();
            expect((await box(field)).height).toBe(24);
            await viewRadio(page, 'Rows').check();
            expect(await cutOff()).toBeLessThanOrEqual(0);
            await field.fill('A');
            await expect.poll(async () => (await box(field)).height).toBe(24);
        });

        test('a collapsed item without a title shows the start of its query on one line', async ({page}) => {
            await enterItemQuery(page, 0, Array.from({length: 40}, (_, n) => 'word' + n).join(' OR '));
            await titleField(page, 0).fill('');
            await button(page, 'Collapse query 1').click();
            await expect(titleField(page, 0)).toHaveAttribute('placeholder', /^word0 OR word1/);
            expect((await box(titleField(page, 0))).height).toBe(24);
        });
    });
}

test('a title is one line of text: Enter, a pasted line break, and Tab selects it', async ({page, browserName}) => {
    await openWorkspace(page, [A, B]);
    for (const view of ['Cards', 'Rows'] as const) {
        await viewRadio(page, view).check();
        const field = titleField(page, 0);
        await field.fill('one');
        await page.keyboard.press('Enter');
        await expect(field).toHaveValue('one');
        // As a paste does: text with a line break in the middle, at the cursor
        await field.evaluate((element: HTMLTextAreaElement) => {
            element.setRangeText('a\nb', 1, 1, 'end');
            element.dispatchEvent(new Event('input'));
        });
        await expect(field).toHaveValue('oa bne');
        expect(await field.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe(4);
        await expect.poll(() => linkTitles(page)).toEqual(['oa bne', 'B']);

        await button(page, 'Collapse query 1').focus();
        await page.keyboard.press(browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
        await expect(field).toBeFocused();
        await page.keyboard.type('New');
        await expect(field).toHaveValue('New');
    }
});

test.describe('the link', () => {
    test('a link without view opens in cards, and stays without it', async ({page}) => {
        await openWorkspace(page, [A, B]);
        await reopenWithLinkParams(page, {db: 'pubmed'}, 2);
        await expect(viewRadio(page, 'Cards')).toBeChecked();
        await expectView(page, 'Cards');
        expect(await linkTitles(page)).toEqual(['A', 'B']);
        expect(await linkQueries(page)).toEqual([A.query, B.query]);
        await expect(page.getByLabel('Database', {exact: true})).toHaveValue('pubmed');
        await titleField(page, 0).fill('A2');
        await expect.poll(() => linkTitles(page)).toEqual(['A2', 'B']);
        expect(await linkView(page)).toBeNull();
    });

    test('view=minimal opens a clear WORKSPACE in rows, with an input and the example buttons', async ({page}) => {
        await page.goto('/workspace/?view=minimal');
        await waitForItems(page, 1);
        await expect(viewRadio(page, 'Rows')).toBeChecked();
        await expect(button(page, 'Show example')).toBeVisible();
        await expect(button(page, 'Show a multiline search example')).toBeVisible();
        await expect(button(page, '+ Add query at the top')).toBeVisible();
        await expect(emptyItemInput(page, 0)).toBeVisible();
        await enterItemQuery(page, 0, 'kidney');
        await expect.poll(() => linkQueries(page)).toEqual(['kidney']);
        expect(await linkView(page)).toBe('minimal');
    });

    for (const value of ['', 'foo', 'Minimal']) {
        test(`view=${value} opens in cards and leaves the link`, async ({page}) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await openWorkspace(page, [A]);
            await reopenWithLinkParams(page, {view: value}, 1);
            await expect(viewRadio(page, 'Cards')).toBeChecked();
            await expectView(page, 'Cards');
            await expect.poll(() => linkView(page)).toBeNull();
            expect(errors).toEqual([]);
        });
    }
});

test('an EDITOR opened directly ignores view', async ({page}) => {
    await page.goto('/index.html?view=minimal');
    await expect(page.locator('html')).not.toHaveAttribute('data-view');
    await expect(page.getByRole('radio', {name: 'Rows', exact: true})).toHaveCount(0);
    await expect(queryBox(page)).toBeVisible();
});
