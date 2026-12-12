// @ts-check
import {test, expect} from './base-test';
import {itemQuery, linkState, titleField, waitForItems} from './helpers';
import links from '../unit/cases/links.json';

// Every link format the EDITOR and the WORKSPACE ever wrote still opens, with the same queries, titles, database and
// view: the frozen links of unit/cases/links.json (unit/links.test.js reads them without a page). Shared and
// bookmarked links hold people's search strategies. When a link format changes, add links of the old and the new
// format there, and never change or remove one to make a test pass.

for (const {name, link, title, query} of links.editor) {
    test(`EDITOR link: ${name}`, async ({page}) => {
        await page.goto('/index.html' + link);
        // Also in an item (?ws=…), where the query box and the title field are hidden.
        await expect(page.locator('#query-input1')).toHaveValue(query);
        await expect(page.locator('#query-title1')).toHaveValue(title);
    });
}

for (const {name, link, items, database, view} of links.workspace) {
    test(`WORKSPACE link: ${name}`, async ({page}) => {
        await page.goto('/workspace/' + link);
        await waitForItems(page, items.length);
        for (const [n, item] of items.entries()) {
            await expect(titleField(page, n)).toHaveValue(item.title);
            expect(await itemQuery(page, n)).toBe(item.query);
        }
        await expect(page.getByLabel('Database', {exact: true})).toHaveValue(database ?? '');
        if (view === 'minimal') {
            await expect(page.locator('html')).toHaveAttribute('data-view', 'minimal');
        } else {
            await expect(page.locator('html')).not.toHaveAttribute('data-view', 'minimal');
        }
        // The WORKSPACE writes it again in the newest format, after the #, with the same state.
        await expect.poll(() => page.evaluate(() => location.search + '|' + location.hash.startsWith('#items=')))
            .toBe('|true');
        expect(await linkState(page)).toEqual({items, database, view: view === 'minimal' ? 'minimal' : null});
        // And that link opens the same again.
        await page.goto('about:blank');
        await page.goBack();
        await waitForItems(page, items.length);
        for (const [n, item] of items.entries()) {
            expect(await itemQuery(page, n)).toBe(item.query);
        }
    });
}
