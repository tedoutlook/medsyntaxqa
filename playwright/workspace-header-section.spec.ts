// @ts-check
import {test, expect, type Page} from './base-test';
import {
    headerSectionToggle, itemFrame, itemQuery, linkQueries, openHeaderSection, openItemBox, openWorkspace,
    unfinishedEditDialog, waitForItems, workspaceItem,
} from './helpers';

// The WORKSPACE header's section "Links, colours, import/export & help" (product-development/WORKSPACE-HEADER-SECTION.md): the tool
// links, Colours, Keyboard keys manual and Scope editor manual, collapsed for a new visitor and remembered in the browser. View,
// Database and "Report an issue" stay visible. The numbers are its scenarios.

const A = {title: 'A', query: 'heart OR lung'};
const B = {title: 'B', query: 'kidney AND renal'};
const C = {title: 'C', query: '"young child" OR infant'};

const link = (page: Page, name: string) => page.getByRole('link', {name, exact: true});
const colours = (page: Page) => page.getByLabel('Colours', {exact: true});
const keysHelp = (page: Page) => page.locator('details.keys-help');
const scopeManual = (page: Page) => page.locator('details.scope-manual');
const numberKeys = (page: Page) => page.getByRole('checkbox', {name: 'Number keys work on the whole page'});
const viewRadio = (page: Page, name: 'Full' | 'Minimal') => page.getByRole('radio', {name, exact: true});

/** What the section holds is visible (open) or gone, also for the keyboard and screen readers (collapsed). */
async function expectSectionOpen(page: Page, open: boolean) {
    await expect(headerSectionToggle(page)).toHaveAttribute('aria-expanded', String(open));
    for (const part of [link(page, 'MedSyntax Editor (opens in a new tab)'), link(page, 'MedSyntax Framework (opens in a new tab)'), colours(page),
        page.getByText('Keyboard keys manual', {exact: true}), page.getByText('Scope editor manual', {exact: true})]) {
        await (open ? expect(part).toBeVisible() : expect(part).toBeHidden());
    }
    // display: none takes them out of the accessibility tree as well
    await expect(page.getByRole('navigation', {name: 'MedSyntax tools'})).toHaveCount(open ? 1 : 0);
}

/**
 * The two help panels' states are stored. The page stores one at its toggle event, which the browser fires a moment after
 * the click: a test that reloads right away gets there first.
 */
async function expectHelpStored(page: Page, keys: 'open' | 'closed', scope: 'open' | 'closed') {
    await expect.poll(() => page.evaluate(() => [localStorage.getItem('medsyntaxqa-header-keys'),
        localStorage.getItem('medsyntaxqa-header-scope-manual')])).toEqual([keys, scope]);
}

test.beforeEach(async ({page}) => {
    await openWorkspace(page, [A, B, C]);
});

test('1. a new visitor sees it collapsed; View, Database and Report an issue stay', async ({page}) => {
    await expectSectionOpen(page, false);
    await expect(headerSectionToggle(page)).toBeVisible();
    await expect(page.getByRole('button', {name: 'Export…', exact: true})).toBeHidden();
    await expect(link(page, 'Report an issue (opens in a new tab)')).toBeVisible();
    await expect(viewRadio(page, 'Full')).toBeVisible();
    await expect(page.getByLabel('Database', {exact: true})).toBeVisible();
    // View and Database on one row
    const view = (await page.locator('.view-modes').boundingBox())!;
    const database = (await page.locator('.database-control').boundingBox())!;
    expect(Math.abs(view.y + view.height / 2 - (database.y + database.height / 2))).toBeLessThan(4);
    expect(database.x).toBeGreaterThan(view.x);
});

// WORKSPACE-COMPACT-LAYOUT.md, CMP-1, CMP-2 and CMP-6
test('the header is one row from 1366px, and opening the section leaves its toggle in place', async ({page}) => {
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    for (const width of [1366, 1920]) {
        await page.setViewportSize({width, height: 768});
        const parts = [];
        for (const selector of ['.brand', '.view-modes', '.database-control', '#header-section-toggle']) {
            parts.push(await box(selector));
        }
        for (const [n, part] of parts.entries()) {
            expect(Math.abs(part.y + part.height / 2 - (parts[0].y + parts[0].height / 2))).toBeLessThan(4);
            if (n > 0) {
                expect(part.x).toBeGreaterThanOrEqual(parts[n - 1].x + parts[n - 1].width);
            }
        }
        expect((await box('.card')).y).toBeLessThanOrEqual(80);

        const toggle = await box('#header-section-toggle');
        await headerSectionToggle(page).click();
        await expectSectionOpen(page, true);
        expect(await box('#header-section-toggle')).toEqual(toggle);
        // Its contents are below the row, as wide as the items.
        const content = await box('#header-section-content');
        const card = await box('.card');
        expect(content.y).toBeGreaterThanOrEqual(toggle.y + toggle.height);
        expect(Math.abs(content.width - card.width)).toBeLessThan(1);
        expect(card.y).toBeGreaterThan(content.y + content.height);
        await headerSectionToggle(page).click();
    }
});

test('2. opening it shows its contents with both help panels collapsed; the state survives a reload', async ({page}) => {
    await headerSectionToggle(page).click();
    await expectSectionOpen(page, true);
    await expect(keysHelp(page)).not.toHaveAttribute('open');
    await expect(scopeManual(page)).not.toHaveAttribute('open');
    await expect(link(page, 'MedSyntax Editor (opens in a new tab)')).toHaveAttribute('target', '_blank');
    // Export and import (workspace-import-export.spec.ts)
    await expect(page.getByRole('button', {name: 'Export…', exact: true})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Import…', exact: true})).toBeVisible();

    await page.reload();
    await waitForItems(page, 3);
    await expectSectionOpen(page, true);
    await headerSectionToggle(page).click();
    await expectSectionOpen(page, false);
    await page.reload();
    await waitForItems(page, 3);
    await expectSectionOpen(page, false);
});

test('a remembered open section is open from the first paint', async ({page}) => {
    await openHeaderSection(page);
    // Stop the page right after the head scripts: no module, no DOMContentLoaded handler has run yet.
    await page.route(/\/scripts\/workspace\/main\.js/, () => {});
    await page.reload({waitUntil: 'commit'});
    await expect(page.locator('html')).toHaveAttribute('data-header-section', 'open');
    await expect(link(page, 'MedSyntax Editor (opens in a new tab)')).toBeVisible();
});

test('3. other tabs open it as remembered', async ({page, context}) => {
    await openHeaderSection(page);
    const other = await context.newPage();
    await other.goto('/workspace/');
    await expect(other.locator('html')).toHaveAttribute('data-header-section', 'open');
    await expect(headerSectionToggle(other)).toHaveAttribute('aria-expanded', 'true');
});

test('4. opening and collapsing reloads no item and keeps what was typed', async ({page}) => {
    await page.evaluate(() => {
        (window as any).itemLoads = 0;
        document.querySelectorAll('#item-list iframe').forEach((frame) => frame.addEventListener('load', () => {
            (window as any).itemLoads++;
        }));
    });
    await openItemBox(page, 2);
    await page.keyboard.press('End');
    await page.keyboard.type(' OR toddler');
    await headerSectionToggle(page).click();
    await headerSectionToggle(page).click();
    await expect.poll(() => linkQueries(page)).toEqual([A.query, B.query, C.query + ' OR toddler']);
    expect(await itemQuery(page, 2)).toBe(C.query + ' OR toddler');
    expect(await page.evaluate(() => (window as any).itemLoads)).toBe(0);
});

test('5. with a scope edit open, the toggle asks nothing', async ({page}) => {
    const term = itemFrame(page, 2).locator('#medsyntax-target1 .term').first();
    await term.hover();
    await term.click();
    await expect(itemFrame(page, 2).locator('#dynamic-input')).toBeVisible();
    await headerSectionToggle(page).click();
    await expectSectionOpen(page, true);
    await expect(unfinishedEditDialog(page)).not.toHaveAttribute('open');
});

test('6. the help panels keep their own state, also after a reload; the number-keys switch works', async ({page}) => {
    await openHeaderSection(page);
    await page.getByText('Keyboard keys manual', {exact: true}).click();
    await expect(keysHelp(page)).toHaveAttribute('open');
    await headerSectionToggle(page).click();
    await expectSectionOpen(page, false);
    await headerSectionToggle(page).click();
    await expect(keysHelp(page)).toHaveAttribute('open');
    await expect(scopeManual(page)).not.toHaveAttribute('open');

    await page.reload();
    await waitForItems(page, 3);
    await expect(keysHelp(page)).toHaveAttribute('open');
    await expect(scopeManual(page)).not.toHaveAttribute('open');
    await page.getByText('Scope editor manual', {exact: true}).click();
    await page.getByText('Keyboard keys manual', {exact: true}).click();
    await expectHelpStored(page, 'closed', 'open');
    await page.reload();
    await waitForItems(page, 3);
    await expect(keysHelp(page)).not.toHaveAttribute('open');
    await expect(scopeManual(page)).toHaveAttribute('open');

    await page.getByText('Keyboard keys manual', {exact: true}).click();
    await numberKeys(page).uncheck();
    await headerSectionToggle(page).focus();
    await page.keyboard.press('2');
    await page.waitForTimeout(100);
    await expect(headerSectionToggle(page)).toBeFocused();
});

test('7. Escape inside the section collapses it and focuses the toggle; the help panels keep their state', async ({page}) => {
    await openHeaderSection(page);
    await page.getByText('Keyboard keys manual', {exact: true}).click();
    await numberKeys(page).focus();
    await page.keyboard.press('Escape');
    await expectSectionOpen(page, false);
    await expect(headerSectionToggle(page)).toBeFocused();
    await headerSectionToggle(page).click();
    await expect(keysHelp(page)).toHaveAttribute('open');

    // From the (closed) Colours dropdown and a link too. An open dropdown list is drawn by the browser: not tested.
    for (const part of [colours(page), link(page, 'MedSyntax Framework (opens in a new tab)')]) {
        await openHeaderSection(page);
        await part.focus();
        await page.keyboard.press('Escape');
        await expectSectionOpen(page, false);
        await expect(headerSectionToggle(page)).toBeFocused();
    }
    // Escape on the toggle itself changes nothing.
    await page.keyboard.press('Escape');
    await expectSectionOpen(page, false);
    await expect(headerSectionToggle(page)).toBeFocused();
});

test('8. a colour chosen in the section stays when it is collapsed and after a reload', async ({page}) => {
    await openHeaderSection(page);
    await colours(page).selectOption('dark');
    await headerSectionToggle(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await waitForItems(page, 3);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expectSectionOpen(page, false);
});

test('9. keyboard: Tab order, Enter and Space on the toggle, and a digit from it', async ({page, browserName}) => {
    // Like Safari by default, WebKit skips links with Tab; Option+Tab reaches them.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    await page.getByRole('button', {name: 'v0.2 · work in progress'}).focus();
    await page.keyboard.press(tab);
    await expect(link(page, 'Report an issue (opens in a new tab)')).toBeFocused();
    await page.keyboard.press(tab);
    await expect(viewRadio(page, 'Full')).toBeFocused();
    await page.keyboard.press(tab);
    await expect(page.getByLabel('Database', {exact: true})).toBeFocused();
    await page.keyboard.press(tab);
    await expect(headerSectionToggle(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await expectSectionOpen(page, true);
    await expect(headerSectionToggle(page)).toBeFocused();
    await page.keyboard.press(tab);
    await expect(link(page, 'MedSyntax Editor (opens in a new tab)')).toBeFocused();
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
    await page.keyboard.press(' ');
    await expectSectionOpen(page, false);
    await expect(headerSectionToggle(page)).toBeFocused();

    // A digit from the toggle selects that item.
    await page.keyboard.press('2');
    await expect(workspaceItem(page, 1).locator('iframe')).toBeFocused();
});

test('10. minimal view has the same section in the same state', async ({page}) => {
    await openHeaderSection(page);
    await viewRadio(page, 'Minimal').check();
    await expectSectionOpen(page, true);
    await headerSectionToggle(page).click();
    await viewRadio(page, 'Full').check();
    await expectSectionOpen(page, false);
});

test('11. the link does not change when the section opens', async ({page}) => {
    await viewRadio(page, 'Minimal').check();
    await expect.poll(() => page.url()).toContain('view=minimal');
    const before = page.url();
    await headerSectionToggle(page).click();
    await page.waitForTimeout(300);
    expect(page.url()).toBe(before);
    await page.goto(before);
    await waitForItems(page, 3);
    expect(page.url()).toBe(before);
    await expectSectionOpen(page, true);
});

test('12. no horizontal scroll at 375px wide, open or collapsed, in both views', async ({page}) => {
    await page.setViewportSize({width: 375, height: 812});
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    for (const view of ['Full', 'Minimal'] as const) {
        await viewRadio(page, view).check();
        for (let n = 0; n < 2; n++) {
            await headerSectionToggle(page).click();
            await expect.poll(overflow).toBeLessThanOrEqual(0);
        }
    }
    await openHeaderSection(page);
    await page.getByText('Keyboard keys manual', {exact: true}).click();
    await page.getByText('Scope editor manual', {exact: true}).click();
    await expect.poll(overflow).toBeLessThanOrEqual(0);
});

test('blocked storage: collapsed, and the toggle still works until the page closes', async ({page}) => {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
        get() {
            throw new DOMException('blocked', 'SecurityError');
        },
    }));
    await page.reload();
    await waitForItems(page, 3);
    await expectSectionOpen(page, false);
    await headerSectionToggle(page).click();
    await expectSectionOpen(page, true);
    await page.getByText('Keyboard keys manual', {exact: true}).click();
    await expect(keysHelp(page)).toHaveAttribute('open');
});

test('an EDITOR opened directly has no header section, also with it stored as open', async ({page}) => {
    await openHeaderSection(page);
    await page.goto('/index.html');
    await expect(headerSectionToggle(page)).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-header-section');
});
