// @ts-check
import {test, expect, type Page} from './base-test';
import {
    enterItemQuery, enterQuery, itemFrame, itemQuery, linkQueries, linkTitles, openWorkspace, queryBox, titleField,
    waitForItems, workspaceItem, workspaceItems,
} from './helpers';

// The database choice of the WORKSPACE: one database for all items, as db=<id> in the link; each item checks its
// query against it (site/scripts/databases.js, ported from the Medsyntax Framework of MedsyntaxQA).

const databaseChoice = (page: Page) => page.getByLabel('Database', {exact: true});

/** The database warnings of item n (#warnings-database), by kind of finding. */
const databaseWarnings = (page: Page, n: number) => itemFrame(page, n).locator('#warnings-database .warning-database');

const linkDatabase = (page: Page) => page.evaluate(() => new URLSearchParams(location.search).get('db'));

/** Open a WORKSPACE with these items, and with extra parameters (such as db=embase) in its link. */
async function openWorkspaceWith(page: Page, items: {title?: string, query?: string}[], extra: string) {
    await openWorkspace(page, items);
    await page.goto(page.url() + '&' + extra);
    await waitForItems(page, items.length);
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
        await expect(page.locator('#database-choice-sub')).toHaveText('No syntax checks for a database');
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

test.describe('choosing a database', () => {
    test('is saved in the link, and No database removes it again', async ({page}) => {
        await openWorkspace(page, [{title: 'A', query: 'diabet*[tiab]'}]);
        await chooseDatabase(page, 'Embase');
        await expect.poll(() => linkDatabase(page)).toBe('embase');
        await expect(page.locator('#database-choice-sub')).toHaveText('Embase.com');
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

        await workspaceItem(page, 1).locator('[data-part="add"]').click();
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
    const cases: {database: string, id: string, query: string, findings: string[]}[] = [
        {database: 'Embase', id: 'embase', query: 'diabet*[tiab] OR insulin', findings: ['wrong-db']},
        {database: 'Embase', id: 'embase', query: 'diabet*:ti,ab OR insulin', findings: []},
        {database: 'Embase', id: 'embase', query: 'diabet*:ti,ab,k', findings: ['field-tag']},
        {database: 'PubMed', id: 'pubmed', query: 'diabet* and insulin', findings: ['op-case']},
        {database: 'PubMed', id: 'pubmed', query: 'diabet* AND NOT insulin', findings: ['double-op']},
        {database: 'Scopus', id: 'scopus', query: 'diabet* NOT insulin', findings: ['not-op']},
        {database: 'Scopus', id: 'scopus', query: 'diabet* AND NOT insulin', findings: []},
        {database: 'Web of Science', id: 'wos', query: 'diabet* OR insulin', findings: ['no-field-tag']},
        {database: 'Web of Science', id: 'wos', query: 'TS=(diabet* OR insulin)', findings: []},
        {database: 'Ovid', id: 'ovid', query: 'wom?n OR colo$r', findings: []},
        {database: 'Cochrane Library', id: 'cochrane', query: 'colo$r', findings: ['wildcard']},
        // Every database at least once, and the syntax of one database in another.
        {database: 'Ovid', id: 'ovid', query: 'anxiet*.ti,ab,ag.', findings: ['field-tag']},
        {database: 'Ovid', id: 'ovid', query: 'hand NEAR/ hygiene', findings: ['prox-number']},
        {database: 'Embase', id: 'embase', query: 'hand NEAR/ hygiene', findings: ['prox-number']},
        {database: 'Embase', id: 'embase', query: 'hand NEAR/3 hygiene', findings: []},
        {database: 'CINAHL (EBSCO)', id: 'ebsco', query: 'TI diabet* OR AB diabet*', findings: []},
        {database: 'CINAHL (EBSCO)', id: 'ebsco', query: 'hand N3 hygiene', findings: []},
        {database: 'CINAHL (EBSCO)', id: 'ebsco', query: 'diabet*:ti,ab', findings: ['wrong-db']},
        {database: 'MEDLINE (EBSCO)', id: 'medlineebsco', query: '(MH "Diabetes Mellitus+") AND insulin', findings: []},
        {database: 'MEDLINE (EBSCO)', id: 'medlineebsco', query: 'hand adj3 hygiene', findings: ['wrong-db']},
        {database: 'PsycINFO (Ovid)', id: 'psycovid', query: 'anxiet*.ti,ab,ag.', findings: []},
        {database: 'PsycINFO (EBSCO)', id: 'psycebsco', query: 'DE "Anxiety"', findings: []},
        {database: 'PsycINFO (EBSCO)', id: 'psycebsco', query: 'MH "Anxiety"', findings: ['field-tag']},
        {database: 'Europe PMC', id: 'europepmc', query: 'TITLE_ABS:diabet* AND PUB_YEAR:[2020 TO 2026]', findings: []},
        {database: 'Europe PMC', id: 'europepmc', query: '"hand hygiene"~3', findings: []},
        {database: 'Europe PMC', id: 'europepmc', query: 'TITLE_AB:diabet*', findings: ['field-tag']},
        {database: 'PubMed', id: 'pubmed', query: '"hand hygiene"~3', findings: ['wrong-db']},
        {database: 'PubMed', id: 'pubmed', query: '"hand hygiene"[tiab:~3]', findings: []},
        {database: 'PubMed', id: 'pubmed', query: '"hand hygiene"[mh:~3]', findings: ['field-tag']},
    ];
    for (const {database, id, query, findings} of cases) {
        test(`${database}: ${query}`, async ({page}) => {
            await openWorkspaceWith(page, [{title: 'A', query}], 'db=' + id);
            await expect(databaseChoice(page)).toHaveValue(id);
            await expectFindings(page, 0, findings);
        });
    }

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

    test('offers every database, after No database', async ({page}) => {
        await openWorkspace(page, [{title: 'A', query: 'heart'}]);
        await expect(databaseChoice(page).locator('option')).toHaveText([
            'No database', 'PubMed', 'Embase', 'Ovid', 'CINAHL (EBSCO)', 'MEDLINE (EBSCO)', 'PsycINFO (Ovid)',
            'PsycINFO (EBSCO)', 'Cochrane Library', 'Web of Science', 'Scopus', 'Europe PMC',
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
