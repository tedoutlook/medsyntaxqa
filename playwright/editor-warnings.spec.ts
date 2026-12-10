// @ts-check
import {test, expect} from './base-test';
import {enterQuery, expectWarnings, queryBox, target} from './helpers';

// EDITOR (site/index.html): syntax warnings. Bracket warnings first, then quote,
// duplicate-operator, misplaced-operator and ambiguous-operator warnings. Which query gives which warning is in unit/cases/editor.json;
// here every warning shows and hides at least once.
//
// Bracket warnings:
//
// renderParsedQuery shows a warning when brackets don't balance, and both
// warnings when they are in the wrong order (a closing bracket before the first
// opening one). A missing closing bracket used to also trigger the order check,
// showing both warnings instead of one.

const warnings = {
    open: '#warning-bracket-open',          // Too many ( / not enough )
    close: '#warning-bracket-close',        // Too many ) / not enough (
    squareOpen: '#warning-square-bracket-open',
    squareClose: '#warning-square-bracket-close',
};

// Each case: the query and the bracket warnings that must be visible. All other
// bracket warnings must be hidden.
const cases = [
    {query: ') heart OR cardiac (', shown: ['open', 'close']},
    {query: '] heart tiab [', shown: ['squareOpen', 'squareClose']},
];

test.describe('EDITOR bracket warnings', () => {
    test.beforeEach(async ({page}) => {
        page.on('dialog', (dialog) => dialog.dismiss());
        await page.goto('/index.html');
    });

    for (const {query, shown} of cases) {
        test(`${JSON.stringify(query)} shows ${shown.join(' + ')}`, async ({page}) => {
            await enterQuery(page, query);
            for (const [name, selector] of Object.entries(warnings)) {
                if (shown.includes(name)) {
                    await expect(page.locator(selector), `${name} warning`).toBeVisible();
                } else {
                    await expect(page.locator(selector), `${name} warning`).toBeHidden();
                }
            }
        });
    }

    test('fixing the query hides the warning again', async ({page}) => {
        await enterQuery(page, '(heart OR cardiac');
        await expect(page.locator(warnings.open)).toBeVisible();

        await enterQuery(page, '(heart OR cardiac)');
        for (const selector of Object.values(warnings)) {
            await expect(page.locator(selector)).toBeHidden();
        }
    });
});

test.describe('EDITOR quote warning', () => {
    test.beforeEach(async ({page}) => {
        await page.goto('/index.html');
    });

    test('an unpaired quote shows the warning', async ({page}) => {
        await enterQuery(page, '"heart');
        await expectWarnings(page, ['warning-quotes']);
    });

    test('scope editing is off while the quotes are unbalanced', async ({page}) => {
        await enterQuery(page, '"heart OR lung');
        await expectWarnings(page, ['warning-quotes']);
        await target(page).locator('.term', {hasText: 'lung'}).hover();
        await expect(target(page).locator('.hover')).toHaveCount(0);
    });
});

test.describe('EDITOR duplicate operator warnings', () => {
    test.beforeEach(async ({page}) => {
        await page.goto('/index.html');
    });

    const cases = [
        {query: 'heart AND AND lung', warning: 'warning-double-and', element: '.double-boolean-and'},
        {query: 'heart OR OR lung', warning: 'warning-double-or', element: '.double-boolean-or'},
    ];
    for (const {query, warning, element} of cases) {
        test(`${JSON.stringify(query)} shows ${warning}`, async ({page}) => {
            await enterQuery(page, query);
            await expectWarnings(page, [warning]);
            await expect(target(page).locator(element)).toHaveCount(1);
        });
    }

    test('removing the duplicate hides the warning', async ({page}) => {
        await enterQuery(page, 'heart AND AND lung');
        await expectWarnings(page, ['warning-double-and']);
        await enterQuery(page, 'heart AND lung');
        await expectWarnings(page, []);
    });
});

test.describe('EDITOR misplaced operator warning', () => {
    test.beforeEach(async ({page}) => {
        await page.goto('/index.html');
    });

    test('shows for two operators in a row, and hides when one is removed', async ({page}) => {
        await enterQuery(page, 'heart AND OR lung');
        await expectWarnings(page, ['warning-misplaced-operator']);
        await enterQuery(page, 'heart AND lung');
        await expectWarnings(page, []);
    });

    test('an operator at the end gives no warning until the query box is left', async ({page}) => {
        await queryBox(page).focus();
        await page.keyboard.type('heart AND ');
        // Rendered, so checked
        await expect(target(page).locator('.boolean.and')).toHaveCount(1);
        await expectWarnings(page, []);
        await queryBox(page).blur();
        await expectWarnings(page, ['warning-misplaced-operator']);
    });

    test('a link with an operator at the end shows the warning', async ({page}) => {
        await page.goto(await page.evaluate(() =>
            `/index.html?query=${(window as any).LZString.compressToEncodedURIComponent('heart AND')}`));
        await expectWarnings(page, ['warning-misplaced-operator']);
    });
});

test.describe('EDITOR ambiguous operator warning', () => {
    test.beforeEach(async ({page}) => {
        await page.goto('/index.html');
    });

    test('AND and OR at one level show the warning and flag both operators', async ({page}) => {
        await enterQuery(page, 'heart AND lung OR liver');
        await expectWarnings(page, ['warning-ambiguous-and']);
        await expect(target(page).locator('.boolean-error-and')).toHaveCount(1);
        await expect(target(page).locator('.boolean-error-or')).toHaveCount(1);
    });

    test('is not checked while there is a bracket error', async ({page}) => {
        await enterQuery(page, '(heart AND lung OR liver');
        await expectWarnings(page, ['warning-bracket-open']);
        await expect(target(page).locator('.boolean-error-and, .boolean-error-or')).toHaveCount(0);
    });

    test('adding brackets hides the warning', async ({page}) => {
        await enterQuery(page, 'heart AND lung OR liver');
        await expectWarnings(page, ['warning-ambiguous-and']);
        await enterQuery(page, 'heart AND (lung OR liver)');
        await expectWarnings(page, []);
    });
});
