// @ts-check
// Smoke test of the EDITOR as it is published (npm run smoke; SMOKE_URL for another address). One journey through
// it, to see that an upload arrived whole and works. Behaviour is tested by the other specs.
//
// The published site can be older than this test, so it checks only what a user sees, never the link's format or
// anything else internal.
//
// Not base-test: jQuery comes from the real CDN, as for a user.
import {test, expect} from '@playwright/test';
import {captureAlerts, enterQuery, expectWarnings, normalise, queryBox, target} from './helpers';

// Two OR operators: a scope edit can fix this. It can't fix brackets or quotes, which switch it off.
const queryWithError = '(heart OR OR cardiac) AND infarct*[tiab]';
const fixedGroup = '(heart OR cardiac)';
// A scope edit may put spaces around what it replaces
const fixedQuery = '(heart OR cardiac) AND infarct*[tiab]';

test('the published EDITOR loads, shows a query, lets it be fixed and keeps it', async ({page}, testInfo) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`uncaught error: ${error.message}`));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            problems.push(`console error: ${message.text()} (${message.location().url})`);
        }
    });
    page.on('requestfailed', (request) =>
        problems.push(`request failed: ${request.url()} (${request.failure()?.errorText})`));
    page.on('response', (response) => {
        if (response.status() >= 400) {
            problems.push(`HTTP ${response.status()}: ${response.url()}`);
        }
    });
    const alerts = captureAlerts(page);
    // Not counted as a visitor (site/scripts/infra/usage.js)
    await page.addInitScript(() => localStorage.setItem('medsyntax-usage-opt-out', 'yes'));

    try {
        await test.step('open the EDITOR', async () => {
            // Relative, so that SMOKE_URL can have a path
            await page.goto('./');
            await expect(queryBox(page)).toBeVisible();

            // The published files have their commit in their names (deploy/); the local server's don't.
            const script = await page.locator('script[type="module"]').getAttribute('src');
            const commit = /scripts-([0-9a-f]+)\//.exec(script || '')?.[1] || 'unversioned';
            testInfo.annotations.push({type: 'published commit', description: commit});
            console.log(`[${testInfo.project.name}] ${page.url()} runs commit: ${commit}`);
        });

        await test.step('type a query with an error', async () => {
            await enterQuery(page, queryWithError);
            await expect(target(page).locator('.term', {hasText: 'cardiac'})).toBeVisible();
            await expectWarnings(page, ['warning-double-or']);
        });

        await test.step('fix it with a scope edit', async () => {
            const part = target(page).locator('.term', {hasText: 'cardiac'});
            const input = page.locator('#dynamic-input');
            await part.hover();
            await expect(target(page).locator('.hover').first()).toBeVisible();
            await part.click();
            await input.fill(fixedGroup);
            await input.press('Enter');
            await expect(input).toHaveCount(0);
            await expect.poll(async () => normalise(await queryBox(page).inputValue())).toBe(fixedQuery);
            await expectWarnings(page, []);
        });

        await test.step('reload and find the query again', async () => {
            await page.reload();
            await expect.poll(async () => normalise(await queryBox(page).inputValue())).toBe(fixedQuery);
            await expect(target(page).locator('.term', {hasText: 'cardiac'})).toBeVisible();
            await expectWarnings(page, []);
        });
    } finally {
        // Also after a failed step: a missing file is usually why it failed
        expect.soft(problems, 'errors and failed requests').toEqual([]);
        expect.soft(alerts, 'alerts').toEqual([]);
    }
});
