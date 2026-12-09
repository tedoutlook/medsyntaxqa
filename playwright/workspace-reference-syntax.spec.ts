// @ts-check
import {test, expect, type Page} from './base-test';
import {
    enterItemQuery, itemFrame, itemQuery, linkQueries, openWorkspace, waitForItems, workspaceItem,
} from './helpers';

// References between items in the syntax of the WORKSPACE's database: Ovid numbers its search lines 1, EBSCO S1,
// the others #1 (refPrefix in site/scripts/databases.js, references.js). A typed #1 in Ovid or EBSCO is a reference
// with a problem until something rewrites it (renumbering, opening a link, another database). In Ovid a bare number
// is a reference only if neither neighbour is a plain word; a comma after a reference makes it none, everywhere.

const databaseChoice = (page: Page) => page.getByLabel('Database', {exact: true});
const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
const chips = (page: Page, n: number) => itemFrame(page, n).locator('.item-ref');
const problemChips = (page: Page, n: number) => itemFrame(page, n).locator('.item-ref.has-problem');
const warning = (page: Page, n: number) => itemFrame(page, n).locator('#warning-references');

/** Open a WORKSPACE with these items and db=<database> in its link, once item n checks against that database. */
async function openWithDatabase(page: Page, items: {title?: string, query?: string}[], database: string) {
    await openWorkspace(page, items);
    await page.goto(page.url() + '&db=' + database);
    await waitForItems(page, items.length);
    for (let n = 0; n < items.length; n++) {
        await expect(itemFrame(page, n).locator('#warnings-database')).toHaveAttribute('data-database', database);
    }
}

/** The queries in the items and in the link. */
async function expectQueries(page: Page, queries: string[]) {
    for (let n = 0; n < queries.length; n++) {
        await expect.poll(() => itemQuery(page, n)).toBe(queries[n]);
    }
    await expect.poll(() => linkQueries(page)).toEqual(queries);
}

async function copiedFullQuery(page: Page, n: number): Promise<string> {
    return page.evaluate(async (position) => {
        const copied: string[] = [];
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {writeText: (text: string) => {
                copied.push(text);
                return Promise.resolve();
            }},
        });
        const item = document.querySelectorAll('#item-list li.item')[position];
        (item.querySelector('[data-part="copy-full"]') as HTMLButtonElement).click();
        await new Promise((resolve) => setTimeout(resolve, 20));
        return copied[0] || '';
    }, n);
}

test.describe('references in Ovid: 1', () => {
    test('a bare number is a reference, also in brackets; a #1 in the link is written the Ovid way', async ({page}) => {
        await openWithDatabase(page, [{query: 'aa'}, {query: 'bb'}, {query: '(1 OR #2) AND 1'}], 'ovid');
        await expectQueries(page, ['aa', 'bb', '(1 OR 2) AND 1']);
        await expect(chips(page, 2)).toHaveText(['1', '2', '1']);
        await expect(problemChips(page, 2)).toHaveCount(0);
        expect(await copiedFullQuery(page, 2)).toBe('((aa) OR (bb)) AND (aa)');
    });

    test('numbers in words, with a field or in quotes are no references', async ({page}) => {
        await openWithDatabase(page, [{query: 'aa'}, {query: 'hand adj3 hygiene OR 2020.yr. OR "1" OR 1'}], 'ovid');
        await expect(chips(page, 1)).toHaveText(['1']);
    });

    test('a bare number next to a plain word is no reference', async ({page}) => {
        const queries = ['type 2 diabetes', 'diabetes type 2', '2 diabetes', '1 adj3 2', 'limit 1 to english language',
            '(1 AND diabetes) NOT 2'];
        await openWithDatabase(page, [{query: 'aa'}, {query: 'bb'}, ...queries.map((query) => ({query}))], 'ovid');
        const expected = [[], [], [], ['1', '2'], ['1'], ['1', '2']];
        for (let n = 0; n < queries.length; n++) {
            await expect(chips(page, n + 2)).toHaveText(expected[n]);
        }
    });

    test('choosing Ovid keeps a #1 between words, with a problem', async ({page}) => {
        await openWorkspace(page, [{query: 'aa'}, {query: 'type #1 diabetes OR #1'}]);
        await databaseChoice(page).selectOption({label: 'Ovid'});
        await expectQueries(page, ['aa', 'type #1 diabetes OR 1']);
        await expect(problemChips(page, 1)).toHaveText(['#1']);
    });

    test('a missing reference has a problem in the Ovid form', async ({page}) => {
        await openWithDatabase(page, [{query: 'aa'}, {query: '1 OR 5'}], 'ovid');
        await expect(problemChips(page, 1)).toHaveText(['5']);
        await expect(warning(page, 1)).toHaveText('5: there is no query 5.');
    });

    test('renumbering writes references the Ovid way', async ({page}) => {
        await openWithDatabase(page, [{query: 'aa'}, {query: 'bb'}, {query: '#1 OR 2'}], 'ovid');
        await button(page, 'Duplicate query 1').click();
        await waitForItems(page, 4);
        await expectQueries(page, ['aa', 'aa', 'bb', '1 OR 3']);
        await expect(chips(page, 3)).toHaveText(['1', '3']);
    });

    test('the multiline search example uses the Ovid form', async ({page}) => {
        await page.goto('/workspace/?db=ovid');
        await waitForItems(page, 1);
        await button(page, 'Show a multiline search example').click();
        await waitForItems(page, 9);
        await expect.poll(() => itemQuery(page, 2)).toBe('1 OR 2');
        await expect.poll(() => itemQuery(page, 8)).toBe('(1 OR 2) AND (4 AND (5 OR (6 AND 2)))');
        await expect(chips(page, 8)).toHaveText(['1', '2', '4', '5', '6', '2']);
    });
});

test.describe('references in EBSCO: S1', () => {
    test('S1 and #1 are references, a bare number is not', async ({page}) => {
        await openWithDatabase(page, [{query: 'aa'}, {query: 'bb'}, {query: 'S1 OR #2 OR 1'}], 'ebsco');
        await expectQueries(page, ['aa', 'bb', 'S1 OR S2 OR 1']);
        await expect(chips(page, 2)).toHaveText(['S1', 'S2']);
        expect(await copiedFullQuery(page, 2)).toBe('(aa) OR (bb) OR 1');
    });
});

test.describe('numbers in proximity operators', () => {
    // Each database's own proximity syntax, with one real reference (item 1) at the end
    for (const [database, query, reference] of [
        ['pubmed', '"hand hygiene"[tiab:~3] OR #1', '#1'],
        ['embase', 'hand NEAR/3 hygiene OR hand NEXT/2 washing OR #1', '#1'],
        ['ovid', '(hand adj3 hygiene).ti,ab. OR hand adj hygiene OR 1', '1'],
        ['psycovid', 'social adj3 anxiety OR 1', '1'],
        ['ebsco', 'hand N3 hygiene OR hand W3 washing OR S1', 'S1'],
        ['medlineebsco', 'hand N3 hygiene OR S1', 'S1'],
        ['psycebsco', 'social N3 anxiety OR S1', 'S1'],
        ['cochrane', 'hand NEAR/3 hygiene OR hand NEXT washing OR #1', '#1'],
        ['wos', 'TS=(hand NEAR/3 hygiene) OR #1', '#1'],
        ['scopus', 'hand W/3 hygiene OR hand PRE/2 washing OR #1', '#1'],
        ['europepmc', 'TITLE_ABS:"hand hygiene"~3 OR #1', '#1'],
    ]) {
        test(`are no references: ${database}`, async ({page}) => {
            await openWithDatabase(page, [{query: 'aa'}, {query}], database);
            await expect(chips(page, 1)).toHaveText([reference]);
            await expect(problemChips(page, 1)).toHaveCount(0);
            await expect(warning(page, 1)).toBeHidden();
            // Nothing is rewritten, and only the reference is replaced in the full query.
            await expectQueries(page, ['aa', query]);
            expect(await copiedFullQuery(page, 1)).toBe(query.slice(0, -reference.length) + '(aa)');
        });
    }
});

test.describe('choosing another database', () => {
    test('rewrites the references of every item in its form, and back', async ({page}) => {
        await openWorkspace(page, [{query: 'aa 1'}, {query: 'bb'}, {query: '#1 OR (#2 AND #1)'}, {query: '#3 NOT S2'}]);
        await databaseChoice(page).selectOption({label: 'Ovid'});
        // aa 1: a number after a plain word is no reference in Ovid.
        await expectQueries(page, ['aa 1', 'bb', '1 OR (2 AND 1)', '3 NOT S2']);
        await expect(chips(page, 2)).toHaveText(['1', '2', '1']);

        await databaseChoice(page).selectOption({label: 'CINAHL (EBSCO)'});
        await expectQueries(page, ['aa 1', 'bb', 'S1 OR (S2 AND S1)', 'S3 NOT S2']);
        await expect(chips(page, 3)).toHaveText(['S3', 'S2']);

        await databaseChoice(page).selectOption({label: 'Embase'});
        await expectQueries(page, ['aa 1', 'bb', '#1 OR (#2 AND #1)', '#3 NOT #2']);
        await expect(chips(page, 2)).toHaveText(['#1', '#2', '#1']);

        await page.reload();
        await waitForItems(page, 4);
        await expectQueries(page, ['aa 1', 'bb', '#1 OR (#2 AND #1)', '#3 NOT #2']);
    });

    test('between databases with the same form, nothing changes', async ({page}) => {
        await openWorkspace(page, [{query: 'aa'}, {query: '#1 OR 1'}]);
        await databaseChoice(page).selectOption({label: 'PubMed'});
        await expect(itemFrame(page, 1).locator('#warnings-database')).toHaveAttribute('data-database', 'pubmed');
        await databaseChoice(page).selectOption({label: 'Scopus'});
        await expect(itemFrame(page, 1).locator('#warnings-database')).toHaveAttribute('data-database', 'scopus');
        await expectQueries(page, ['aa', '#1 OR 1']);
    });

    test('a typed #1 stays as typed, as a reference with a problem', async ({page}) => {
        await openWorkspace(page, [{query: 'aa'}, {query: 'bb'}, {query: 'cc'}]);
        await databaseChoice(page).selectOption({label: 'Ovid'});
        await expect(itemFrame(page, 1).locator('#warnings-database')).toHaveAttribute('data-database', 'ovid');
        await enterItemQuery(page, 1, '#1 OR 1');
        await enterItemQuery(page, 2, '2');
        await expect(chips(page, 1)).toHaveText(['#1', '1']);
        await expect(problemChips(page, 1)).toHaveText(['#1']);
        await expect(problemChips(page, 1)).toHaveAttribute('title', '#1: Ovid writes a reference as 1');
        await expect(warning(page, 1)).toHaveText('#1: Ovid writes a reference as 1.');
        await expect(workspaceItem(page, 1).locator('[data-part="copy-full"]')).toBeDisabled();
        // An item that refers to it has a problem too.
        await expect(problemChips(page, 2)).toHaveText(['2']);
        await expectQueries(page, ['aa', '#1 OR 1', '2']);

        // Renumbering rewrites it, and the problem is gone.
        await button(page, 'Duplicate query 1').click();
        await waitForItems(page, 4);
        await expectQueries(page, ['aa', 'aa', '1 OR 1', '3']);
        await expect(problemChips(page, 2)).toHaveCount(0);
        await expect(warning(page, 2)).toBeHidden();
        await expect(workspaceItem(page, 2).locator('[data-part="copy-full"]')).toBeEnabled();
        await expect(problemChips(page, 3)).toHaveCount(0);
    });

    test('in EBSCO, a typed #1 has a problem too', async ({page}) => {
        await openWithDatabase(page, [{query: 'aa'}, {query: 'bb'}], 'ebsco');
        await enterItemQuery(page, 1, 'S1 OR #1');
        await expect(problemChips(page, 1)).toHaveText(['#1']);
        await expect(warning(page, 1)).toHaveText('#1: EBSCO writes a reference as S1.');
    });
});

test.describe('a comma after a reference', () => {
    for (const [database, query, hint] of [
        ['ovid', '1, 2', '1, is no reference: a comma doesn\'t combine queries. Write 1 OR 2 (or AND).'],
        ['pubmed', '#1; #2', '#1; is no reference: a semicolon doesn\'t combine queries. Write #1 OR #2 (or AND).'],
        ['ebsco', 'S1, S2', 'S1, is no reference: a comma doesn\'t combine queries. Write S1 OR S2 (or AND).'],
    ]) {
        test(`makes it none, with a hint: ${database}`, async ({page}) => {
            await openWithDatabase(page, [{query: 'aa'}, {query: 'bb'}, {query}], database);
            await expect(warning(page, 2)).toHaveText(hint);
            // The last one has no comma after it, but in Ovid its neighbour (1,) is no operator.
            await expect(chips(page, 2)).toHaveCount(database === 'ovid' ? 0 : 1);
            const copyFull = workspaceItem(page, 2).locator('[data-part="copy-full"]');
            await (database === 'ovid' ? expect(copyFull).toBeHidden() : expect(copyFull).toBeEnabled());
        });
    }

    test('no hint for commas in field codes', async ({page}) => {
        await openWithDatabase(page, [{query: 'aa'}, {query: 'diabet*.ti,ab. OR 1'}], 'ovid');
        await expect(chips(page, 1)).toHaveText(['1']);
        await expect(warning(page, 1)).toBeHidden();
    });
});
