// @ts-check
import {test, expect} from './base-test';
import {openHeaderSection, openItemBox, openWorkspace, waitForItems} from './helpers';

// WORKSPACE layout: screenshots, light, dark and greyscale. After an intended change:
// npx playwright test workspace-layout --update-snapshots, look at the new images, and commit them.

for (const colorScheme of ['light', 'dark', 'greyscale'] as const) for (const view of ['full', 'minimal'] as const) {
    // Full keeps its old names: workspace-light.png. Minimal: workspace-minimal-light.png.
    const name = view === 'full' ? `workspace-${colorScheme}.png` : `workspace-minimal-${colorScheme}.png`;
    test(`WORKSPACE layout, ${colorScheme}${view === 'minimal' ? ', minimal view' : ''}`, async ({page}) => {
        await openWorkspace(page, [
            {title: 'Heart', query: '(heart OR (cardiac AND lung)) AND child*[tiab]'},
            {query: 'stroke NOT "young child"'},
            {title: 'With a warning', query: '(heart OR lung'},
            {title: 'Open query box', query: 'kidney OR renal'},
        ]);
        // Light is the default; dark through the system setting, greyscale as a stored choice. The dropdown is in the
        // header section, which stays collapsed here.
        if (colorScheme === 'dark') {
            await page.emulateMedia({colorScheme: 'dark'});
            await page.evaluate(() => localStorage.setItem('medsyntaxqa-color-mode', 'system'));
        } else if (colorScheme === 'greyscale') {
            await page.evaluate(() => localStorage.setItem('medsyntaxqa-color-mode', 'greyscale'));
        }
        if (colorScheme !== 'light') {
            await page.reload();
            await waitForItems(page, 4);
        }
        if (view === 'minimal') {
            // No Edit query button: the box of item 4 stays closed.
            await page.getByRole('radio', {name: 'Minimal', exact: true}).check();
        } else {
            await openItemBox(page, 3);
        }
        // iframe-resizer has fitted every item
        await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('#item-list iframe')].every((frame) =>
            Math.abs((frame as HTMLIFrameElement).offsetHeight
                - (frame as HTMLIFrameElement).contentDocument!.body.offsetHeight) < 3))).toBe(true);
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(page).toHaveScreenshot(name, {fullPage: true, maxDiffPixelRatio: 0});
    });
}

// The header section "Links, colours, import/export & help" open, with Keyboard keys manual open in it, in light full view.
test('WORKSPACE layout, light, header section open', async ({page}) => {
    await openWorkspace(page, [{title: 'Heart', query: '(heart OR (cardiac AND lung)) AND child*[tiab]'}]);
    await openHeaderSection(page);
    await page.getByText('Keyboard keys manual', {exact: true}).click();
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('#item-list iframe')].every((frame) =>
        Math.abs((frame as HTMLIFrameElement).offsetHeight
            - (frame as HTMLIFrameElement).contentDocument!.body.offsetHeight) < 3))).toBe(true);
    // No focus outline or hover colour on the clicked toggles
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.mouse.move(0, 0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page).toHaveScreenshot('workspace-header-section-open-light.png', {fullPage: true, maxDiffPixelRatio: 0});
});

// The dialogs of export and import (workspace-import-export.spec.ts), light, dark and greyscale: the import dialog with
// the question about the database and a note.
for (const colorScheme of ['light', 'dark', 'greyscale'] as const) {
    test(`WORKSPACE layout, ${colorScheme}, export and import dialogs`, async ({page}) => {
        await openWorkspace(page, [{title: 'Heart', query: 'heart OR cardiac'}]);
        if (colorScheme === 'dark') {
            await page.emulateMedia({colorScheme: 'dark'});
            await page.evaluate(() => localStorage.setItem('medsyntaxqa-color-mode', 'system'));
        } else if (colorScheme === 'greyscale') {
            await page.evaluate(() => localStorage.setItem('medsyntaxqa-color-mode', 'greyscale'));
        }
        await page.reload();
        await waitForItems(page, 1);
        await openHeaderSection(page);
        await page.getByRole('button', {name: 'Export…', exact: true}).click();
        const exportDialog = page.locator('#export-dialog');
        // A fixed name: the one it has holds the time.
        await page.getByLabel('File name', {exact: true}).fill('medsyntax-2026-12-22-0930');
        await page.mouse.move(0, 0);
        await expect(exportDialog).toHaveScreenshot(`workspace-export-dialog-${colorScheme}.png`, {maxDiffPixelRatio: 0});
        await page.keyboard.press('Escape');

        await page.locator('#import-file').setInputFiles({name: 'strategy.csv', mimeType: 'text/csv', buffer: Buffer.from(
            'Number;Title;Query;Database\r\n1;;;Ovid\r\n2;X;xx;Ovid\r\n3;Y;yy;PubMed\r\n')});
        const importDialog = page.locator('#import-dialog');
        await expect(importDialog).toBeVisible();
        await page.mouse.move(0, 0);
        await expect(importDialog).toHaveScreenshot(`workspace-import-dialog-${colorScheme}.png`, {maxDiffPixelRatio: 0});
    });
}
