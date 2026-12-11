// @ts-check
import {test, expect} from './base-test';
import {openItemBox, openWorkspace} from './helpers';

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
        // Light is the default; dark through the system setting, greyscale through the dropdown.
        if (colorScheme === 'dark') {
            await page.emulateMedia({colorScheme: 'dark'});
            await page.getByLabel('Colours', {exact: true}).selectOption('system');
        } else if (colorScheme === 'greyscale') {
            await page.getByLabel('Colours', {exact: true}).selectOption('greyscale');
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
