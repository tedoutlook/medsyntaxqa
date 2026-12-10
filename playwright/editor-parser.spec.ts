// @ts-check
import {test, expect} from './base-test';
import {enterQuery, expectWarnings, queryBox, target} from './helpers';

// EDITOR (site/index.html): how the parser (core/) and render-tree.js turn a query into visualisation
// elements, and how syntaxCheck cleans up the input first. How each query is parsed and cleaned up is in
// unit/cases/editor.json; here only that the page shows it.

test.describe('EDITOR parser output', () => {
    test.beforeEach(async ({page}) => {
        await page.goto('/index.html');
    });

    // Each case: a query and the number of elements expected per selector. Together they have every class of
    // render-tree.js, except the double operators (editor-warnings.spec.ts).
    const cases = [
        {name: 'every kind of part', query: '((heart[tiab] OR "heart attack") AND \'aged\'/exp) NOT (lung NEAR/3 liver:ti,ab)',
            expected: {'.term': 3, '.quote-term': 2, '.square-brackets': 1, '.embase': 3, '.near': 1, '.brackets': 3,
                '.brackets .brackets': 1, '.boolean.and': 1, '.boolean.or': 1, '.boolean.not': 1}},
        {name: 'unpaired brackets', query: ') ] heart [ (',
            expected: {'.lonely-bracket-open': 1, '.lonely-bracket-close': 1, '.lonely-square-bracket-open': 1,
                '.lonely-square-bracket-close': 1, '.brackets': 0, '.square-brackets': 0}},
    ];

    for (const {name, query, expected} of cases) {
        test(`renders ${name}: ${JSON.stringify(query)}`, async ({page}) => {
            await enterQuery(page, query);
            for (const [selector, count] of Object.entries(expected)) {
                await expect(target(page).locator(selector), selector).toHaveCount(count);
            }
            // The visualisation always shows the whole query text.
            await expect(target(page)).toHaveText(query);
        });
    }
});

test.describe('EDITOR input clean-up', () => {
    test.beforeEach(async ({page}) => {
        await page.goto('/index.html');
    });

    test('a missing space next to a bracket is added, so the operator is recognised', async ({page}) => {
        await enterQuery(page, 'heart AND(lung)');
        await expect(queryBox(page)).toHaveValue('heart AND (lung)');
        await expect(target(page).locator('.boolean.and')).toHaveCount(1);
        await expect(target(page).locator('.brackets')).toHaveCount(1);
    });

    test('line breaks become spaces', async ({page}) => {
        await enterQuery(page, 'heart\nAND\nlung');
        await expect(queryBox(page)).toHaveValue('heart AND lung');
        await expect(target(page).locator('.boolean.and')).toHaveCount(1);
        await expectWarnings(page, []);
    });

    test('repeated spaces collapse to one', async ({page}) => {
        await enterQuery(page, 'heart   AND    lung');
        await expect(queryBox(page)).toHaveValue('heart AND lung');
    });
});
