// @ts-check
import {test, expect, type Page} from './base-test';
import {
    enterItemQuery, enterQuery, itemFrame, itemQuery, linkQueries, linkTitles, openWorkspace, queryBox, stableMiddle,
    titleField, waitForItems, workspaceItem, workspaceItems,
    linkState, reopenWithLinkParams,
} from './helpers';

// The database choice of the WORKSPACE: one database for all items, as db=<id> in the link; each item checks its
// query against it (site/scripts/databases.js, ported from the Medsyntax Framework of MedsyntaxQA). Which query gives
// which finding in which database is in unit/cases/databases.json.

const databaseChoice = (page: Page) => page.getByLabel('Database', {exact: true});

/** The database warnings of item n (#warnings-database), by kind of finding. */
const databaseWarnings = (page: Page, n: number) => itemFrame(page, n).locator('#warnings-database .warning-database');

const linkDatabase = async (page: Page) => (await linkState(page)).database;

/** Open a WORKSPACE with these items, and with extra parameters (such as db=embase) in its link. */
async function openWorkspaceWith(page: Page, items: {title?: string, query?: string}[], extra: string) {
    await openWorkspace(page, items);
    await reopenWithLinkParams(page, Object.fromEntries(new URLSearchParams(extra)), items.length);
}

/** Item n shows exactly these kinds of database finding (data-finding), in this order, once it checks against the
 *  database of the WORKSPACE (so no findings means none were found, not that the item hasn't heard yet). */
async function expectFindings(page: Page, n: number, keys: string[]) {
    const database = await databaseChoice(page).inputValue();
    await expect(itemFrame(page, n).locator('#warnings-database')).toHaveAttribute('data-database', database);
    await expect.poll(() => databaseWarnings(page, n).evaluateAll(
        (elements) => elements.filter((element) => (element as HTMLElement).offsetParent !== null)
            .map((element) => (element as HTMLElement).dataset.finding))).toEqual(keys);
}

async function chooseDatabase(page: Page, label: string) {
    await databaseChoice(page).selectOption({label});
}

test.describe('a link without a database', () => {
    const items = [
        {title: 'A', query: 'diabet*[tiab] and insulin'},
        {title: 'B', query: 'diabet*:ti,ab'},
        {title: 'C', query: '#1 OR #2'},
    ];

    test('opens as before: every item, no database, no database warnings', async ({page}) => {
        await openWorkspace(page, items);
        await expect(databaseChoice(page)).toHaveValue('');
        // For screen readers, and as the dropdown's tooltip
        await expect(databaseChoice(page)).toHaveAccessibleDescription('No syntax checks for a database');
        await expect(databaseChoice(page)).toHaveAttribute('title', 'No syntax checks for a database');
        expect(await linkTitles(page)).toEqual(['A', 'B', 'C']);
        expect(await linkQueries(page)).toEqual(items.map(({query}) => query));
        for (let n = 0; n < items.length; n++) {
            expect(await itemQuery(page, n)).toBe(items[n].query);
            await expectFindings(page, n, []);
        }
        // The reference chips are there as before.
        await expect(itemFrame(page, 2).locator('#item-refs')).toBeAttached();
        expect(await linkDatabase(page)).toBeNull();
    });

    test('stays without a database after a change', async ({page}) => {
        await openWorkspace(page, items);
        await enterItemQuery(page, 1, 'diabet*.ti,ab.');
        await titleField(page, 0).fill('A2');
        await expect.poll(() => linkQueries(page)).toEqual(['diabet*[tiab] and insulin', 'diabet*.ti,ab.', '#1 OR #2']);
        expect(await linkDatabase(page)).toBeNull();
        expect(page.url()).not.toContain('db=');
    });

    for (const value of ['', 'unknown']) {
        test(`db=${value} is no database`, async ({page}) => {
            await openWorkspaceWith(page, items, 'db=' + value);
            await expect(databaseChoice(page)).toHaveValue('');
            for (let n = 0; n < items.length; n++) {
                await expectFindings(page, n, []);
            }
            expect(await linkTitles(page)).toEqual(['A', 'B', 'C']);
        });
    }
});

test.describe('the example buttons', () => {
    // The queries of every database: unit/examples.test.js
    test('load a search in the syntax of the chosen database, without warnings', async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
        await chooseDatabase(page, 'Embase');
        await page.getByRole('button', {name: 'Show a multiline search example'}).click();
        await waitForItems(page, 9);
        await expect.poll(() => itemQuery(page, 0)).toBe("'clinical handover'/exp");
        await expect(titleField(page, 0)).toHaveValue('Population: Emtree terms');
        for (let n = 0; n < 9; n++) {
            await expectFindings(page, n, []);
        }
    });

    test('Show example follows the last choice', async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
        await chooseDatabase(page, 'Embase');
        await chooseDatabase(page, 'Web of Science');
        await page.getByRole('button', {name: 'Show example'}).click();
        await waitForItems(page, 4);
        await expect.poll(() => itemQuery(page, 1)).toBe('TS=(SBAR OR ISBAR OR SBAR-R OR ISBARR OR ISOBAR)');
        await expectFindings(page, 1, []);
    });
});

test.describe('choosing a database', () => {
    test('is saved in the link, and No database removes it again', async ({page}) => {
        await openWorkspace(page, [{title: 'A', query: 'diabet*[tiab]'}]);
        await chooseDatabase(page, 'Embase');
        await expect.poll(() => linkDatabase(page)).toBe('embase');
        await expect(databaseChoice(page)).toHaveAccessibleDescription('Embase.com');
        await expect(databaseChoice(page)).toHaveAttribute('title', 'Embase.com');
        await expectFindings(page, 0, ['wrong-db']);
        await chooseDatabase(page, 'No database');
        await expect.poll(() => linkDatabase(page)).toBeNull();
        await expectFindings(page, 0, []);
    });

    test('applies to every item, also one added later, and survives a reload', async ({page}) => {
        await openWorkspace(page, [{title: 'A', query: 'diabet*[tiab]'}, {title: 'B', query: 'insulin[mh]'}]);
        await chooseDatabase(page, 'Embase');
        await expectFindings(page, 0, ['wrong-db']);
        await expectFindings(page, 1, ['wrong-db']);

        // The warnings make item 0 higher a moment after they show, which moves this button from under the mouse.
        const add = workspaceItem(page, 1).locator('[data-part="add"]');
        await stableMiddle(page, add);
        await add.click();
        await waitForItems(page, 3);
        await enterItemQuery(page, 2, 'heart[tiab]');
        await expectFindings(page, 2, ['wrong-db']);

        await page.reload();
        await waitForItems(page, 3);
        await expect(databaseChoice(page)).toHaveValue('embase');
        for (let n = 0; n < 3; n++) {
            await expectFindings(page, n, ['wrong-db']);
        }
    });

    test('does not reload the items', async ({page}) => {
        await openWorkspace(page, [{title: 'A', query: 'a'}, {title: 'B', query: 'b'}]);
        const frames = page.locator('#item-list iframe');
        await frames.evaluateAll((elements) => elements.forEach((frame) => {
            ((frame as HTMLIFrameElement).contentWindow as any).notReloaded = true;
        }));
        await chooseDatabase(page, 'Scopus');
        await expect.poll(() => linkDatabase(page)).toBe('scopus');
        expect(await frames.evaluateAll((elements) => elements.map(
            (frame) => ((frame as HTMLIFrameElement).contentWindow as any).notReloaded))).toEqual([true, true]);
    });
});

test.describe('the checks per database', () => {
    test('a finding about the whole query has a warning without a spot', async ({page}) => {
        await openWorkspaceWith(page, [{title: 'A', query: 'diabet* OR insulin'}], 'db=wos');
        await expect(databaseChoice(page)).toHaveValue('wos');
        await expectFindings(page, 0, ['no-field-tag']);
        await expect(databaseWarnings(page, 0).locator('mark')).toHaveCount(0);
    });

    test('the warning names the spot and counts repeats', async ({page}) => {
        await openWorkspaceWith(page, [{title: 'A', query: 'heart[tiab] OR lung[tiab]'}], 'db=embase');
        const warning = databaseWarnings(page, 0);
        await expect(warning).toHaveCount(1);
        await expect(warning).toContainText('“[tiab]” is PubMed syntax. In Embase, write diabet*:ti,ab,kw.');
        await expect(warning.locator('mark')).toHaveText('[tiab]');
        await expect(warning).toContainText('(2 times)');
    });

    test('proximity without a number names the way of the chosen database', async ({page}) => {
        await openWorkspaceWith(page, [{title: 'A', query: 'hand NEAR/ hygiene'}], 'db=embase');
        await expect(databaseWarnings(page, 0)).toContainText('NEAR/ needs the number of words between the terms, for example hand NEAR/3 hygiene.');
        await chooseDatabase(page, 'Ovid');
        await expectFindings(page, 0, ['prox-number']);
        await expect(databaseWarnings(page, 0)).toContainText('Ovid does not use NEAR/n: write hand adj3 hygiene.');
    });

    test('shows the operators of the chosen database, and follows a change', async ({page}) => {
        const query = 'hand adj3 hygiene OR hand N3 washing';
        await openWorkspace(page, [{title: 'A', query}]);
        const proximity = itemFrame(page, 0).locator('#search-string .near');
        await expectFindings(page, 0, []);
        await expect(proximity).toHaveCount(0);
        await chooseDatabase(page, 'Ovid');
        await expect(proximity).toHaveText(['adj3']);
        await chooseDatabase(page, 'CINAHL (EBSCO)');
        await expect(proximity).toHaveText(['N3']);
        await chooseDatabase(page, 'PubMed');
        await expect(proximity).toHaveCount(0);
        expect(await itemQuery(page, 0)).toBe(query);
        expect(await linkQueries(page)).toEqual([query]);
    });

    test('Scopus: AND NOT is one operator', async ({page}) => {
        await openWorkspaceWith(page, [{title: 'A', query: 'heart AND NOT lung'}], 'db=scopus');
        await expect(itemFrame(page, 0).locator('#search-string .boolean')).toHaveText(['AND NOT']);
        await expect(itemFrame(page, 0).locator('#search-string .term')).toHaveText(['heart', 'lung']);
    });

    test('a change of database leaves an open scope edit open', async ({page}) => {
        await openWorkspace(page, [{title: 'A', query: 'hand adj3 hygiene OR soap'}]);
        const item = itemFrame(page, 0);
        await item.locator('#search-string .term', {hasText: 'soap'}).click();
        // The scope is the whole line: a part with its neighbours, up to the nearest brackets.
        await item.locator('#dynamic-input').fill('foot adj3 hygiene OR water');
        await chooseDatabase(page, 'Ovid');
        await expect(item.locator('#warnings-database')).toHaveAttribute('data-database', 'ovid');
        await expect(item.locator('#dynamic-input')).toHaveValue('foot adj3 hygiene OR water');
        await item.locator('#dynamic-input').press('Enter');
        await expect.poll(async () => (await itemQuery(page, 0)).trim()).toBe('foot adj3 hygiene OR water');
        await expect(item.locator('#search-string .near')).toHaveText(['adj3']);
    });

    test('offers every database, after No database', async ({page}) => {
        await openWorkspace(page, [{title: 'A', query: 'heart'}]);
        await expect(databaseChoice(page).locator('option')).toHaveText([
            'No database', 'PubMed', 'Embase', 'Ovid', 'CINAHL (EBSCO)', 'MEDLINE (EBSCO)', 'PsycINFO (Ovid)',
            'PsycINFO (EBSCO)', 'Cochrane Library', 'Web of Science', 'Scopus', 'Europe PMC',
            'Ichushi-Web (experimental)',
        ]);
    });

    test('references to other items are not database syntax', async ({page}) => {
        await openWorkspaceWith(page, [
            {title: 'A', query: 'TS=(heart)'}, {title: 'B', query: 'TS=(lung)'}, {title: 'C', query: '#1 AND #2'},
        ], 'db=wos');
        await expectFindings(page, 2, []);
        // A missing item (#2? once item 2 is removed) is not a ? wildcard, in PubMed nor anywhere else.
        await chooseDatabase(page, 'PubMed');
        await enterItemQuery(page, 2, '#1 AND #2? AND #?');
        await expectFindings(page, 2, []);
    });

    test('a changed query is checked again', async ({page}) => {
        await openWorkspaceWith(page, [{title: 'A', query: 'diabet*[tiab]'}], 'db=embase');
        await expectFindings(page, 0, ['wrong-db']);
        await enterItemQuery(page, 0, 'diabet*:ti,ab');
        await expectFindings(page, 0, []);
    });
});

test('the EDITOR opened directly has no database checks', async ({page}) => {
    await page.goto('/index.html?db=embase');
    await enterQuery(page, 'diabet*[tiab] and insulin');
    await expect(page.locator('#warnings-database')).toHaveCount(0);
    await expect(page.locator('.warning-database')).toHaveCount(0);
    await expect(queryBox(page)).toHaveValue('diabet*[tiab] and insulin');
    expect(await workspaceItems(page).count()).toBe(0);
});
