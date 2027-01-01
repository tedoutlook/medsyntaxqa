// @ts-check
import {test, expect, type Page} from './base-test';
import {
    enterItemQuery, itemBox, itemFrame, itemQuery, linkQueries, linkState, openItemBox, openWorkspace,
    reopenWithLinkParams,
} from './helpers';

// Ichushi-Web as the WORKSPACE's database (product-development/ICHUSHI-WEB.md): what the page does with it. Which
// query gives which finding, operators and clean-up is in unit/cases/databases.json.

const databaseChoice = (page: Page) => page.getByLabel('Database', {exact: true});
const visual = (page: Page, n: number) => itemFrame(page, n).locator('#search-string');
const implicitAnd = (page: Page, n: number) => visual(page, n).locator('.boolean.and.implicit');

test('is marked as experimental in the dropdown', async ({page}) => {
    await openWorkspace(page, [{title: 'A', query: '糖尿病/TH'}]);
    await databaseChoice(page).selectOption({label: 'Ichushi-Web (experimental)'});
    await expect(databaseChoice(page)).toHaveAccessibleDescription(/Work in progress.*not tested in Ichushi-Web/);
    await expect.poll(async () => (await linkState(page)).database).toBe('ichushi');
});

test('choosing it writes full-width syntax half-width, also with references in another form', async ({page}) => {
    await openWorkspace(page, [{title: 'A', query: '糖尿病／TH　or　看護/TA'}, {title: 'B', query: '1　and　小児'}]);
    await reopenWithLinkParams(page, {db: 'ovid'}, 2);
    expect(await itemQuery(page, 0)).toBe('糖尿病／TH　or　看護/TA');
    await databaseChoice(page).selectOption('ichushi');
    await expect.poll(() => linkQueries(page)).toEqual(['糖尿病/TH or 看護/TA', '#1 and 小児']);
    await expect(visual(page, 0).locator('.boolean.or')).toHaveCount(1);
});

test('the query box keeps full-width syntax while typing, until it is left', async ({page}) => {
    await openWorkspace(page, [{title: 'A', query: '糖尿病/TH'}]);
    await databaseChoice(page).selectOption('ichushi');
    await openItemBox(page, 0);
    await itemBox(page, 0).fill('糖尿病／TH　and　看護');
    await itemBox(page, 0).press('End');
    await expect(itemBox(page, 0)).toHaveValue('糖尿病／TH　and　看護');
    await itemBox(page, 0).blur();
    await expect(itemBox(page, 0)).toHaveValue('糖尿病/TH and 看護');
});

test('a space that means AND is drawn as one, and a scope edit keeps the space', async ({page}) => {
    await openWorkspace(page, [{title: 'A', query: 'PT=総説 CK=ヒト'}]);
    await expect(implicitAnd(page, 0)).toHaveCount(0);
    await databaseChoice(page).selectOption('ichushi');
    await expect(implicitAnd(page, 0)).toHaveCount(1);
    expect(await implicitAnd(page, 0).evaluate((element) => getComputedStyle(element, '::before').content)).toBe('"AND"');

    const term = visual(page, 0).locator('.term').first();
    await term.hover();
    await term.click();
    const input = itemFrame(page, 0).locator('#dynamic-input');
    await expect(input).toHaveValue('PT=総説 CK=ヒト');
    // Full-width brackets count as brackets once it is accepted
    await input.fill('PT=総説 （小児　or　成人）');
    await input.press('Enter');
    await expect(input).toHaveCount(0);
    expect((await itemQuery(page, 0)).trim()).toBe('PT=総説 (小児 or 成人)');
    await expect(visual(page, 0).locator('.brackets')).toHaveCount(1);
});

test('its warnings show, and go with another database', async ({page}) => {
    await openWorkspace(page, [{title: 'A', query: 'x'}]);
    await databaseChoice(page).selectOption('ichushi');
    await enterItemQuery(page, 0, '糖尿病/TX or 看護/TA 小児');
    const warnings = itemFrame(page, 0).locator('#warnings-database .warning-database');
    await expect(warnings).toHaveCount(1);
    await expect(warnings).toContainText('is not a field tag in Ichushi-Web');
    // The space counts as an AND next to the OR
    await expect(itemFrame(page, 0).locator('#warning-ambiguous-and')).toBeVisible();
    await databaseChoice(page).selectOption('');
    await expect(warnings).toHaveCount(0);
    await expect(itemFrame(page, 0).locator('#warning-ambiguous-and')).toBeHidden();
});
