import {readFileSync} from 'node:fs';
import {test, expect, type Page} from './base-test';
import {answerUnfinishedEdit, enterItemQuery, enterQuery, itemFrame, openHeaderSection, queryBox, target, waitForItems}
    from './helpers';

// Visits and actions counted in Matomo (site/scripts/infra/usage.js; product-development/MATOMO.md). Which fields a
// request has, and when nothing is sent: unit/usage.test.js. Here: that the pages count each visit and action once.
//
// Only the published addresses are counted, so these tests serve site/ under one of them, with Matomo's address
// filled in, so they also pass after the way out (an empty address; MATOMO.md). Nothing reaches the real site or the real Matomo.

const site = 'https://www.medsyntax.org/';
const matomo = site + 'matomo/';
const types: Record<string, string> = {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml',
    gif: 'image/gif'};

/** What is counted: 'view <page>' or 'action <page>: <name>', in order. */
let counted: string[];
/** Every request to Matomo */
let requests: URL[];
let matomoIsDown: boolean;

test.beforeEach(async ({context}) => {
    counted = [];
    requests = [];
    matomoIsDown = false;
    await context.route(site + '**', async (route) => {
        const {pathname} = new URL(route.request().url());
        const path = pathname.slice(1).replace(/(^|\/)$/, '$1index.html');
        let body: Buffer | string;
        try {
            body = readFileSync('site/' + path);
        } catch (error) {
            return route.fulfill({status: 404});
        }
        if (path === 'scripts/infra/usage.js') {
            body = body.toString().replace(/matomo: '[^']*'/, `matomo: '${matomo}'`);
        }
        return route.fulfill({body, contentType: types[path.split('.').pop()!]});
    });
    await context.route(matomo + '**', (route) => {
        const url = new URL(route.request().url());
        const value = (name: string) => url.searchParams.get(name);
        requests.push(url);
        counted.push(value('ca') ? `action ${value('e_c')}: ${value('e_a')}` : `view ${value('action_name')}`);
        return matomoIsDown ? route.abort() : route.fulfill({status: 204});
    });
});

/** For what must not come: every request sent so far has arrived, as one sent after it does. */
async function settle(page: Page) {
    const before = requests.length;
    await page.evaluate((address) => fetch(address, {mode: 'no-cors'}).catch(() => {}), matomo + 'marker');
    await expect.poll(() => requests.length).toBeGreaterThan(before);
    const marker = requests.findIndex((url) => url.pathname.endsWith('/marker'));
    requests.splice(marker, 1);
    counted.splice(marker, 1);
}

test('EDITOR: one visit, and each action once', async ({page}) => {
    await page.goto(site);
    await expect.poll(() => counted).toEqual(['view MedSyntax']);
    await page.locator('#demo-button').click();
    await page.locator('#copy-query-button').click();
    await page.locator('#copy-link-button').click();
    await page.locator('#clear-button').click();
    await settle(page);
    expect(counted).toEqual(['view MedSyntax', 'action EDITOR: demo', 'action EDITOR: copy query',
        'action EDITOR: copy link']);
});

test('EDITOR: a button that waits for an unfinished edit counts once, when it runs', async ({page}) => {
    await page.goto(site);
    await enterQuery(page, 'heart OR lung');
    await target(page).locator('.term', {hasText: 'lung'}).click();
    await expect(page.locator('#dynamic-input')).toBeVisible();
    await page.locator('#copy-query-button').click();
    await settle(page);
    expect(counted).toEqual(['view MedSyntax']);
    await answerUnfinishedEdit(page, 'Discard edit');
    // The button runs once the dialog has closed.
    await expect.poll(() => counted.length).toBe(2);
    await settle(page);
    expect(counted).toEqual(['view MedSyntax', 'action EDITOR: copy query']);
});

test('WORKSPACE: one visit, none for its items, and each action once', async ({page}) => {
    await page.goto(site + 'workspace/');
    await waitForItems(page, 1);
    await page.locator('#add-first-item').click();
    await waitForItems(page, 2);
    await enterItemQuery(page, 0, 'heart OR lung');
    await page.locator('[data-part="add"]').first().click();
    await waitForItems(page, 3);
    // Copy full query shows only for a query with a reference.
    await enterItemQuery(page, 1, '#1 OR kidney');
    await page.locator('[data-part="copy"]').first().click();
    await page.locator('[data-part="copy-full"]:visible').first().click();
    await page.locator('#database-choice').selectOption({index: 1});
    await openHeaderSection(page);
    await page.locator('#export-button').click();
    await page.locator('#export-cancel').click();
    await page.locator('#export-button').click();
    const download = page.waitForEvent('download');
    await page.locator('#export-confirm').click();
    await (await download).cancel();
    await page.locator('#import-file').setInputFiles({name: 'queries.csv', mimeType: 'text/csv',
        buffer: Buffer.from('number;title;query\r\n1;A;kidney\r\n')});
    await page.locator('#import-append').click();
    await waitForItems(page, 4);
    await expect(itemFrame(page, 0).locator('html')).toHaveClass(/ws-embedded/);
    await settle(page);
    expect(counted).toEqual(['view MedSyntaxMulti',
        ...['add query', 'add query', 'copy query', 'copy full query', 'choose database', 'export', 'import']
            .map((name) => 'action WORKSPACE: ' + name)]);
});

test('an older link, with its query in the query string: nothing of it is sent', async ({page}) => {
    const {editor} = JSON.parse(readFileSync('unit/cases/links.json', 'utf8'));
    const {link, query} = editor[0];
    await page.goto(site + link);
    await expect(queryBox(page)).toHaveValue(query);
    await page.locator('#copy-link-button').click();
    await expect.poll(() => counted.length).toBe(2);
    for (const url of requests) {
        expect(url.searchParams.get('url')).toBe(site);
        expect(url.href).not.toMatch(/query(title)?=|heart|Zoekstrategie/);
    }
});

test('the opt-out stops the counting on both pages, and can be taken back', async ({page}) => {
    await page.goto(site);
    await expect.poll(() => counted).toEqual(['view MedSyntax']);
    await page.goto(site + 'privacy.html');
    const optOut = page.getByRole('checkbox', {name: 'Don\'t count my visits'});
    await expect(page.getByRole('status')).toHaveText('Your visits to this address are counted.');
    await optOut.check();
    await expect(page.getByRole('status')).toHaveText('Your visits to this address are not counted.');
    await page.reload();
    await expect(optOut).toBeChecked();
    for (const path of ['', 'workspace/']) {
        await page.goto(site + path);
        await settle(page);
    }
    expect(counted).toEqual(['view MedSyntax']);
    await page.goto(site + 'privacy.html');
    await optOut.uncheck();
    await page.goto(site);
    await expect.poll(() => counted).toEqual(['view MedSyntax', 'view MedSyntax']);
});

test('the pages work when Matomo can\'t be reached', async ({page}) => {
    matomoIsDown = true;
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(site);
    await expect.poll(() => counted).toEqual(['view MedSyntax']);
    await enterQuery(page, 'heart OR lung');
    await page.locator('#copy-query-button').click();
    await expect.poll(() => counted.length).toBe(2);
    await expect(target(page).locator('.term', {hasText: 'lung'})).toBeVisible();
    expect(errors).toEqual([]);
});

test('the privacy page says that a local server is never counted', async ({page}) => {
    await page.goto('/privacy.html');
    await expect(page.getByRole('status')).toHaveText('Visits to this address are never counted.');
});

test('a local server is not counted', async ({page}) => {
    const others: string[] = [];
    page.on('request', (request) => {
        if (request.url().includes('matomo.php')) {
            others.push(request.url());
        }
    });
    await page.goto('/index.html');
    await page.locator('#demo-button').click();
    await expect(target(page).locator('.term').first()).toBeVisible();
    expect(others).toEqual([]);
});
