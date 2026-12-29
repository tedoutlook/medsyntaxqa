// @ts-check
import fs from 'node:fs';
import {test, expect, type Page, type Download} from './base-test';
import links from '../unit/cases/links.json';
import {
    answerUnfinishedEdit, headerSectionToggle, itemFrame, itemQuery, linkQueries, linkState, linkTitles,
    openHeaderSection, openWorkspace, reopenWithLinkParams, titleField, waitForItems, workspaceItem, workspaceItems,
} from './helpers';

// Export and import of the WORKSPACE (product-development/WORKSPACE-IMPORT-EXPORT.md): the buttons in the header
// section, their dialogs, the downloads and what an import does to the list, its references, its database and its
// link. What the files hold and how they are read is tested without a page in unit/workspace-file.test.js and
// unit/cases/workspace-files.json (also in every browser, logic-in-browsers.spec.ts).

const header = 'Number;Title;Query;Database\r\n';
const exportDialog = (page: Page) => page.locator('#export-dialog');
const importDialog = (page: Page) => page.locator('#import-dialog');
const exportButton = (page: Page) => page.getByRole('button', {name: 'Export…', exact: true});
const importButton = (page: Page) => page.getByRole('button', {name: 'Import…', exact: true});
const fileNameField = (page: Page) => page.getByLabel('File name', {exact: true});
const databaseChoice = (page: Page) => page.getByLabel('Database', {exact: true});
const chips = (page: Page, n: number) => itemFrame(page, n).locator('.item-ref');

async function openExport(page: Page) {
    await openHeaderSection(page);
    await exportButton(page).click();
    await expect(exportDialog(page)).toBeVisible();
}

/** Clicks Export in the open dialog and returns the download. */
async function confirmExport(page: Page): Promise<Download> {
    const [download] = await Promise.all([page.waitForEvent('download'),
        exportDialog(page).getByRole('button', {name: 'Export', exact: true}).click()]);
    await expect(exportDialog(page)).toBeHidden();
    return download;
}

async function downloadedBytes(download: Download): Promise<Buffer> {
    return fs.readFileSync((await download.path())!);
}

/** Exports in this format (the label of its radio) and returns the file's name and text. */
async function exportAs(page: Page, format: RegExp): Promise<{name: string, bytes: Buffer, text: string}> {
    await openExport(page);
    await exportDialog(page).getByRole('radio', {name: format}).check();
    const download = await confirmExport(page);
    const bytes = await downloadedBytes(download);
    return {name: download.suggestedFilename(), bytes, text: bytes.toString('utf8')};
}

/** Chooses a file for Import, as the file picker would after the Import button. */
async function chooseFile(page: Page, name: string, contents: string | Buffer) {
    await page.locator('#import-file').setInputFiles({name, mimeType: name.endsWith('.json') ? 'application/json' : 'text/csv',
        buffer: typeof contents === 'string' ? Buffer.from(contents) : contents});
    await expect(importDialog(page)).toBeVisible();
}

const answerImport = (page: Page, button: 'Append' | 'Replace all' | 'Import' | 'Cancel' | 'OK') =>
    importDialog(page).getByRole('button', {name: button, exact: true}).click();

/** The items of the WORKSPACE as the page shows them: title and query. */
async function shownItems(page: Page): Promise<{title: string, query: string}[]> {
    const count = await workspaceItems(page).count();
    const items = [];
    for (let n = 0; n < count; n++) {
        items.push({title: await titleField(page, n).inputValue(), query: await itemQuery(page, n)});
    }
    return items;
}

/** Hover and click the first term of item n: a scope edit opens. */
async function startScopeEdit(page: Page, n: number) {
    const term = itemFrame(page, n).locator('#medsyntax-target1 #search-string .term').first();
    await term.hover();
    await term.click();
    await expect(itemFrame(page, n).locator('#dynamic-input:not(.empty-query-input)')).toBeFocused();
}

const A = {title: 'Population', query: 'heart OR "lung failure"'};
const B = {title: 'Intervention', query: 'drug; new, é ≥ 65'};
const C = {title: 'Both', query: '#1 AND #2'};

test.describe('the buttons', () => {
    test('are in the header section, whose label names import and export', async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
        await expect(headerSectionToggle(page)).toHaveText('Links, colours, import/export & help');
        await expect(exportButton(page)).toBeHidden();
        await openHeaderSection(page);
        await expect(exportButton(page)).toBeVisible();
        await expect(importButton(page)).toBeVisible();
        await expect(page.locator('#import-file')).toBeHidden();
    });

    test('are reached with the keyboard, and the dialog takes the focus and gives it back', async ({page}) => {
        await openWorkspace(page, [A]);
        await openHeaderSection(page);
        await exportButton(page).focus();
        await page.keyboard.press('Enter');
        await expect(exportDialog(page)).toBeVisible();
        await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('#export-dialog'))))
            .toBe(true);
        // The focus stays in the dialog: the page behind it is inert.
        for (let step = 0; step < 8; step++) {
            await page.keyboard.press('Tab');
            expect(await page.evaluate(() => document.activeElement === document.body
                || Boolean(document.activeElement?.closest('#export-dialog')))).toBe(true);
        }
        await page.keyboard.press('Escape');
        await expect(exportDialog(page)).toBeHidden();
        await expect(exportButton(page)).toBeFocused();
        // The header section stays open: Escape was the dialog's.
        await expect(headerSectionToggle(page)).toHaveAttribute('aria-expanded', 'true');
    });

    test('number keys do nothing while a dialog is open', async ({page}) => {
        await openWorkspace(page, [A, B]);
        await openExport(page);
        await page.keyboard.press('2');
        await page.waitForTimeout(1200); // the pause after a typed number
        await expect(exportDialog(page)).toBeVisible();
        await expect(page.locator('#item-list li.is-selected, #item-list li:focus-within')).toHaveCount(0);
    });

    // Found by Bombadil: the item took the focus when it was ready, so Escape and Enter went to it, behind the dialog.
    test('an item that gets ready behind a dialog leaves the focus in it', async ({page}) => {
        await openWorkspace(page, [A]);
        await openHeaderSection(page);
        let release = () => {};
        const held = new Promise<void>((resolve) => { release = resolve; });
        await page.route(/\/index\.html\?ws=/, async (route) => {
            await held;
            await route.continue();
        });
        await workspaceItem(page, 0).getByRole('button', {name: /^Duplicate query/}).click();
        await expect(workspaceItem(page, 1)).toBeVisible();
        // Escape in the title selects the item, which waits until it is ready.
        await titleField(page, 1).press('Escape');
        await exportButton(page).click();
        await expect(exportDialog(page)).toBeVisible();
        release();
        await waitForItems(page, 2);
        expect(await page.evaluate(() => document.activeElement?.closest('dialog')?.id)).toBe('export-dialog');
        await page.keyboard.press('Escape');
        await expect(exportDialog(page)).toBeHidden();
    });
});

test.describe('export', () => {
    test('downloads every item as CSV with semicolons: a BOM, CRLF, the numbers and the database', async ({page}) => {
        await openWorkspace(page, [A, B, C]);
        await databaseChoice(page).selectOption({label: 'Embase'});
        await openExport(page);
        await expect(page.locator('#export-count')).toHaveText('3 queries');
        await expect(fileNameField(page)).toHaveValue(/^medsyntax-\d{4}-\d{2}-\d{2}-\d{4}$/);
        await expect(page.locator('#export-extension')).toHaveText('.csv');
        const download = await confirmExport(page);
        expect(download.suggestedFilename()).toMatch(/^medsyntax-\d{4}-\d{2}-\d{2}-\d{4}\.csv$/);
        const bytes = await downloadedBytes(download);
        expect([...bytes.subarray(0, 3)]).toEqual([0xEF, 0xBB, 0xBF]);
        expect(bytes.subarray(3).toString('utf8')).toBe(header
            + '1;Population;"heart OR ""lung failure""";Embase\r\n'
            + '2;Intervention;"drug; new, é ≥ 65";Embase\r\n'
            + '3;Both;#1 AND #2;Embase\r\n');
    });

    test('the focus outline of the file name leaves the extension free', async ({page}) => {
        await openWorkspace(page, [A]);
        await openExport(page);
        await exportDialog(page).getByRole('radio', {name: /JSON/}).focus();
        await page.keyboard.press('Tab');
        await expect(fileNameField(page)).toBeFocused();
        const space = await page.evaluate(() => {
            const field = document.getElementById('export-file-name')!;
            const {outlineWidth, outlineOffset} = getComputedStyle(field);
            const outlineEnd = field.getBoundingClientRect().right + parseFloat(outlineWidth) + parseFloat(outlineOffset);
            return {outlineWidth, left: document.getElementById('export-extension')!.getBoundingClientRect().left - outlineEnd};
        });
        expect(space.outlineWidth).toBe('3px');
        expect(space.left).toBeGreaterThan(0);
    });

    test('commas, and JSON with a name the user typed; the extension follows the format', async ({page}) => {
        await openWorkspace(page, [A, C]);
        const commas = await exportAs(page, /Excel, commas/);
        expect(commas.text).toBe('\uFEFFNumber,Title,Query,Database\r\n1,Population,"heart OR ""lung failure""",\r\n'
            + '2,Both,#1 AND #2,\r\n');

        await openExport(page);
        await exportDialog(page).getByRole('radio', {name: /JSON/}).check();
        await expect(page.locator('#export-extension')).toHaveText('.json');
        await fileNameField(page).fill('my strategy.csv');
        const download = await confirmExport(page);
        expect(download.suggestedFilename()).toBe('my strategy.json');
        expect(JSON.parse((await downloadedBytes(download)).toString('utf8'))).toEqual({
            format: 'medsyntax-workspace', version: 1, database: null, items: [A, C],
        });
    });

    test('the format chosen last is chosen again, also after a reload', async ({page}) => {
        await openWorkspace(page, [A]);
        await exportAs(page, /JSON/);
        await openExport(page);
        await expect(exportDialog(page).getByRole('radio', {name: /JSON/})).toBeChecked();
        await page.keyboard.press('Escape');
        await page.reload();
        await waitForItems(page, 1);
        await openExport(page);
        await expect(exportDialog(page).getByRole('radio', {name: /JSON/})).toBeChecked();
    });

    test('without a name there is no Export; Cancel and Escape download nothing', async ({page}) => {
        await openWorkspace(page, [A]);
        const downloads: Download[] = [];
        page.on('download', (download) => downloads.push(download));
        await openExport(page);
        const confirm = exportDialog(page).getByRole('button', {name: 'Export', exact: true});
        await fileNameField(page).fill('  /:*?  ');
        await expect(confirm).toBeDisabled();
        await fileNameField(page).press('Enter');
        await expect(exportDialog(page)).toBeVisible();
        await fileNameField(page).fill('x');
        await expect(confirm).toBeEnabled();
        await exportDialog(page).getByRole('button', {name: 'Cancel'}).click();
        await expect(exportDialog(page)).toBeHidden();
        await openExport(page);
        await page.keyboard.press('Escape');
        await expect(exportDialog(page)).toBeHidden();
        await page.waitForTimeout(500);
        expect(downloads).toHaveLength(0);
    });

    test('Enter in the name field exports', async ({page}) => {
        await openWorkspace(page, [A]);
        await openExport(page);
        await fileNameField(page).fill('strategy');
        const [download] = await Promise.all([page.waitForEvent('download'), fileNameField(page).press('Enter')]);
        expect(download.suggestedFilename()).toBe('strategy.csv');
    });

    test('an export changes nothing in the list or the link', async ({page}) => {
        await openWorkspace(page, [A, B, C]);
        const before = await linkState(page);
        await exportAs(page, /semicolons/);
        await exportAs(page, /JSON/);
        expect(await linkState(page)).toEqual(before);
        expect(await shownItems(page)).toEqual([A, B, C]);
    });
});

test.describe('import', () => {
    const file = header + '1;X;xx;\r\n2;Y;yy;\r\n3;Z;#1 AND #2;\r\n';

    test('Append: the items come after the others, with their references renumbered and drawn as chips', async ({page}) => {
        await openWorkspace(page, [A, B]);
        await chooseFile(page, 'strategy.csv', file);
        await expect(page.locator('#import-title')).toHaveText('Import 3 queries');
        await expect(page.locator('#import-text')).toHaveText('3 queries from strategy.csv.');
        await expect(page.locator('#import-database')).toBeHidden();
        await expect(page.locator('#import-replace-warning')).toBeVisible();
        await answerImport(page, 'Append');
        await expect(importDialog(page)).toBeHidden();
        await waitForItems(page, 5);
        expect(await shownItems(page)).toEqual([A, B, {title: 'X', query: 'xx'}, {title: 'Y', query: 'yy'},
            {title: 'Z', query: '#3 AND #4'}]);
        await expect.poll(() => linkQueries(page)).toEqual([A.query, B.query, 'xx', 'yy', '#3 AND #4']);
        expect(await linkTitles(page)).toEqual([A.title, B.title, 'X', 'Y', 'Z']);
        await expect(chips(page, 4)).toHaveText(['#3', '#4']);
        // The chip of #3 has the colour of the third item (as in workspace-references.spec.ts).
        await expect(itemFrame(page, 4).locator('.drawn-ref').first()).toHaveCSS('background-color', 'rgb(137, 202, 38)');
        await expect(page.locator('#workspace-status')).toHaveText('3 queries imported');
    });

    test('Append does not load the other items again', async ({page}) => {
        await openWorkspace(page, [A, B]);
        await page.evaluate(() => document.querySelectorAll<HTMLIFrameElement>('#item-list iframe')
            .forEach((frame) => ((frame.contentWindow as any).keptMarker = 'kept')));
        await chooseFile(page, 'strategy.csv', file);
        await answerImport(page, 'Append');
        await waitForItems(page, 5);
        expect(await page.evaluate(() => [...document.querySelectorAll<HTMLIFrameElement>('#item-list iframe')]
            .map((frame) => (frame.contentWindow as any).keptMarker ?? null))).toEqual(['kept', 'kept', null, null, null]);
    });

    test('Replace all: the file\'s items take the place of all others', async ({page}) => {
        await openWorkspace(page, [A, B, C]);
        await chooseFile(page, 'strategy.json', JSON.stringify({format: 'medsyntax-workspace', version: 1,
            database: null, items: [{title: 'X', query: '#2 OR xx'}, {title: 'Y', query: 'yy'}]}));
        await answerImport(page, 'Replace all');
        await waitForItems(page, 2);
        expect(await shownItems(page)).toEqual([{title: 'X', query: '#2 OR xx'}, {title: 'Y', query: 'yy'}]);
        await expect.poll(() => linkQueries(page)).toEqual(['#2 OR xx', 'yy']);
    });

    test('into an empty WORKSPACE: only Import, which takes the place of the empty item', async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
        await chooseFile(page, 'strategy.csv', file);
        await expect(importDialog(page).getByRole('button', {name: 'Append'})).toBeHidden();
        await expect(importDialog(page).getByRole('button', {name: 'Replace all'})).toBeHidden();
        await expect(page.locator('#import-replace-warning')).toBeHidden();
        await answerImport(page, 'Import');
        await waitForItems(page, 3);
        expect(await shownItems(page)).toEqual([{title: 'X', query: 'xx'}, {title: 'Y', query: 'yy'},
            {title: 'Z', query: '#1 AND #2'}]);
    });

    test('Cancel changes nothing', async ({page}) => {
        await openWorkspace(page, [A, B]);
        const before = await linkState(page);
        await chooseFile(page, 'strategy.csv', file);
        await answerImport(page, 'Cancel');
        await expect(importDialog(page)).toBeHidden();
        await page.waitForTimeout(300);
        expect(await linkState(page)).toEqual(before);
        expect(await shownItems(page)).toEqual([A, B]);
    });

    test('Escape changes nothing', async ({page}) => {
        await openWorkspace(page, [A]);
        await chooseFile(page, 'strategy.csv', file);
        await page.keyboard.press('Escape');
        await expect(importDialog(page)).toBeHidden();
        expect(await shownItems(page)).toEqual([A]);
    });

    test('rows without a title or query are left out, and the dialog says how many', async ({page}) => {
        await openWorkspace(page, [A]);
        await chooseFile(page, 'strategy.csv', header + '1;;;\r\n2;X;#1 OR xx;\r\n3; ; ;\r\n');
        await expect(page.locator('#import-text'))
            .toHaveText('1 query from strategy.csv. 2 rows have no title or query and are left out.');
        await answerImport(page, 'Append');
        await waitForItems(page, 2);
        // The skipped row 1 is gone: its reference is missing.
        expect(await itemQuery(page, 1)).toBe('#1? OR xx');
    });

    test('notes about the file are shown', async ({page}) => {
        await openWorkspace(page, [A]);
        await chooseFile(page, 'strategy.csv', header + '1;X;xx;Medline Plus\r\n');
        await expect(page.locator('#import-notes li'))
            .toHaveText(['The database Medline Plus is unknown here; the file is read as having no database.']);
    });

    test('a Windows-1252 file, as Excel saves CSV on Windows, comes in with its accents and quotes', async ({page}) => {
        await openWorkspace(page, [A]);
        // “Patiënten” and patiënt in Windows-1252: ë is EB, “ and ” are 93 and 94. Curly quotes in the title only: in a
        // query the EDITOR replaces them, with an alert.
        const bytes = Buffer.from([...Buffer.from('Title;Query\r\n', 'latin1'), 0x93,
            ...Buffer.from('Pati', 'latin1'), 0xEB, ...Buffer.from('nten', 'latin1'), 0x94,
            ...Buffer.from(';pati', 'latin1'), 0xEB, ...Buffer.from('nt', 'latin1'), 0x0D, 0x0A]);
        await chooseFile(page, 'excel.csv', bytes);
        await answerImport(page, 'Append');
        await waitForItems(page, 2);
        expect((await shownItems(page))[1]).toEqual({title: '“Patiënten”', query: 'patiënt'});
    });

    test.describe('the database', () => {
        const ovidFile = header + '1;X;xx;Ovid\r\n2;Y;1 OR xx;Ovid\r\n';

        test('is asked only when the file\'s differs; keeping the WORKSPACE\'s rewrites the file\'s references', async ({page}) => {
            await openWorkspace(page, [A, B, C]);
            await databaseChoice(page).selectOption({label: 'Embase'});
            await chooseFile(page, 'ovid.csv', ovidFile);
            await expect(page.locator('#import-database')).toBeVisible();
            await expect(page.getByRole('radio', {name: 'Embase, as now'})).toBeChecked();
            await expect(page.getByRole('radio', {name: 'Ovid, the file\'s'})).not.toBeChecked();
            await answerImport(page, 'Append');
            await waitForItems(page, 5);
            await expect(databaseChoice(page)).toHaveValue('embase');
            expect(await itemQuery(page, 4)).toBe('#4 OR xx');
            expect(await itemQuery(page, 2)).toBe('#1 AND #2');
            expect((await linkState(page)).database).toBe('embase');
        });

        test('taking the file\'s rewrites the references of every item in its form', async ({page}) => {
            await openWorkspace(page, [A, B, C]);
            await databaseChoice(page).selectOption({label: 'Embase'});
            await chooseFile(page, 'ovid.csv', ovidFile);
            await page.getByRole('radio', {name: 'Ovid, the file\'s'}).check();
            await answerImport(page, 'Append');
            await waitForItems(page, 5);
            await expect(databaseChoice(page)).toHaveValue('ovid');
            await expect.poll(() => itemQuery(page, 2)).toBe('1 AND 2');
            expect(await itemQuery(page, 4)).toBe('4 OR xx');
            await expect.poll(async () => (await linkState(page)).database).toBe('ovid');
            await expect(itemFrame(page, 0).locator('#warnings-database')).toHaveAttribute('data-database', 'ovid');
        });

        test('a WORKSPACE without a database takes the file\'s by default, also with Replace all', async ({page}) => {
            await openWorkspace(page, [A]);
            await chooseFile(page, 'ovid.csv', ovidFile);
            await expect(page.getByRole('radio', {name: 'Ovid, the file\'s'})).toBeChecked();
            await expect(page.getByRole('radio', {name: 'No database, as now'})).not.toBeChecked();
            await answerImport(page, 'Replace all');
            await waitForItems(page, 2);
            await expect(databaseChoice(page)).toHaveValue('ovid');
            expect(await itemQuery(page, 1)).toBe('1 OR xx');
        });

        test('is not asked when the file has none or the same one', async ({page}) => {
            await openWorkspace(page, [A]);
            await databaseChoice(page).selectOption({label: 'Ovid'});
            await chooseFile(page, 'none.csv', header + '1;X;xx;\r\n2;Y;#1;\r\n');
            await expect(page.locator('#import-database')).toBeHidden();
            await answerImport(page, 'Append');
            await waitForItems(page, 3);
            await expect(databaseChoice(page)).toHaveValue('ovid');
            expect(await itemQuery(page, 2)).toBe('2'); // #1 of the file, now item 2, in Ovid's form
            await chooseFile(page, 'ovid.csv', ovidFile);
            await expect(page.locator('#import-database')).toBeHidden();
            await answerImport(page, 'Cancel');
        });
    });

    test.describe('a file that can\'t be imported', () => {
        const big = Buffer.alloc(5 * 1024 * 1024 + 1, 'a');
        for (const {name, contents, error} of [
            {name: 'sheet.csv', contents: 'Name;Age\r\nAnn;3\r\n',
                error: 'This file is not a MedSyntaxMulti export: it has no Query column.'},
            {name: 'broken.json', contents: '{"format": "medsyntax-workspace", ', error: 'This JSON file can\'t be read: it is broken.'},
            {name: 'newer.json', contents: JSON.stringify({format: 'medsyntax-workspace', version: 2, items: []}),
                error: 'This file was made by a newer version of MedSyntaxMulti (format version 2).'},
            {name: 'big.csv', contents: big, error: 'The file is too big (5.0 MB); at most 5 MB can be imported.'},
            {name: 'empty.csv', contents: '', error: 'The file is empty.'},
        ]) {
            test(`${name}: the dialog says why, and nothing changes`, async ({page}) => {
                await openWorkspace(page, [A, B]);
                const before = await linkState(page);
                await chooseFile(page, name, contents);
                await expect(page.locator('#import-title')).toHaveText('Can\'t import ' + name);
                await expect(page.locator('#import-text')).toContainText(error);
                await expect(page.locator('#import-text')).toContainText('Nothing has changed.');
                for (const button of ['Append', 'Replace all', 'Import', 'Cancel']) {
                    await expect(importDialog(page).getByRole('button', {name: button, exact: true})).toBeHidden();
                }
                await answerImport(page, 'OK');
                await expect(importDialog(page)).toBeHidden();
                expect(await linkState(page)).toEqual(before);
                expect(await shownItems(page)).toEqual([A, B]);
            });
        }

        // Found by Bombadil: a file that was moved, deleted or changed after it was chosen can't be read.
        test('a file that can\'t be read: the dialog says so, and nothing changes', async ({page}) => {
            await openWorkspace(page, [A]);
            await page.evaluate(() => {
                File.prototype.arrayBuffer = () => Promise.reject(new DOMException('Gone', 'NotReadableError'));
            });
            await chooseFile(page, 'moved.csv', header + '1;X;xx;\r\n');
            await expect(page.locator('#import-title')).toHaveText('Can\'t import moved.csv');
            await expect(page.locator('#import-text'))
                .toHaveText('The file can\'t be read: it may have been moved or changed after it was chosen. Nothing has changed.');
            await answerImport(page, 'OK');
            expect(await shownItems(page)).toEqual([A]);
        });

        test('after an error, a good file shows its choices again', async ({page}) => {
            await openWorkspace(page, [A]);
            await chooseFile(page, 'empty.csv', '');
            await answerImport(page, 'OK');
            await chooseFile(page, 'strategy.csv', file);
            await expect(importDialog(page).getByRole('button', {name: 'Append'})).toBeVisible();
            await expect(importDialog(page).getByRole('button', {name: 'Cancel'})).toBeVisible();
            await expect(page.locator('#import-title')).toHaveText('Import 3 queries');
        });
    });

    test('the same file can be chosen twice', async ({page}) => {
        await openWorkspace(page, [A]);
        for (const count of [2, 3]) {
            await chooseFile(page, 'one.csv', header + '1;X;xx;\r\n');
            await answerImport(page, 'Append');
            await waitForItems(page, count);
        }
    });

    test('while items are still loading', async ({page}) => {
        await openWorkspace(page, [A, B]);
        // The items' pages arrive late.
        await page.route('**/index.html?ws=*', async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            await route.continue();
        });
        await page.reload();
        await chooseFile(page, 'strategy.csv', file);
        await answerImport(page, 'Append');
        await waitForItems(page, 5);
        expect(await shownItems(page)).toEqual([A, B, {title: 'X', query: 'xx'}, {title: 'Y', query: 'yy'},
            {title: 'Z', query: '#3 AND #4'}]);
    });

    test('100 queries at once', async ({page}) => {
        test.setTimeout(180_000);
        await openWorkspace(page, [A]);
        const rows = Array.from({length: 100}, (unused, index) => `${index + 1};T${index + 1};q${index + 1} OR #1;`);
        await chooseFile(page, 'many.csv', header + rows.join('\r\n'));
        await answerImport(page, 'Append');
        await expect(workspaceItems(page)).toHaveCount(101);
        // Every item gets ready; a hundred iframes take a while.
        await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLIFrameElement>('#item-list iframe')]
            .filter((frame) => frame.contentDocument?.body?.classList.contains('ws-iframe-body')).length),
        {timeout: 120_000}).toBe(101);
        expect(await itemQuery(page, 100)).toBe('q100 OR #2');
        await expect.poll(async () => (await linkQueries(page)).length).toBe(101);
    });

    test('works in the rows view', async ({page}) => {
        await openWorkspace(page, [A]);
        await page.getByRole('radio', {name: 'Rows'}).check();
        await expect(page.locator('html')).toHaveAttribute('data-view', 'minimal');
        await chooseFile(page, 'strategy.csv', file);
        await answerImport(page, 'Append');
        await waitForItems(page, 4);
        const exported = await exportAs(page, /JSON/);
        expect(JSON.parse(exported.text).items).toHaveLength(4);
    });
});

test.describe('an unfinished scope edit', () => {
    test('Export asks about it first; then the dialog opens', async ({page}) => {
        await openWorkspace(page, [A, B]);
        await openHeaderSection(page);
        await startScopeEdit(page, 0);
        await exportButton(page).click();
        await answerUnfinishedEdit(page, 'Keep editing', 'Query Population has an unfinished edit.');
        await expect(exportDialog(page)).toBeHidden();
        await exportButton(page).click();
        await answerUnfinishedEdit(page, 'Discard edit');
        await expect(exportDialog(page)).toBeVisible();
    });

    test('Import asks about it first; then the file picker opens', async ({page}) => {
        await openWorkspace(page, [A, B]);
        await openHeaderSection(page);
        await startScopeEdit(page, 1);
        await importButton(page).click();
        const chooser = page.waitForEvent('filechooser');
        await answerUnfinishedEdit(page, 'Accept edit');
        await (await chooser).setFiles({name: 'one.csv', mimeType: 'text/csv', buffer: Buffer.from(header + '1;X;xx;\r\n')});
        await answerImport(page, 'Append');
        await waitForItems(page, 3);
    });
});

test.describe('round trips', () => {
    for (const format of [/semicolons/, /commas/, /JSON/]) {
        test(`export, then import with Replace all, gives the same link: ${format.source}`, async ({page}) => {
            await openWorkspace(page, [A, B, C, {title: 'Odd "quotes";\nand, “lines”', query: '=SUM(A1) OR \'x\' OR "y;z"'}]);
            await databaseChoice(page).selectOption({label: 'CINAHL (EBSCO)'});
            const before = await linkState(page);
            const exported = await exportAs(page, format);
            await chooseFile(page, exported.name, exported.bytes);
            await answerImport(page, 'Replace all');
            await waitForItems(page, 4);
            await expect.poll(() => linkState(page)).toEqual(before);
        });
    }

    for (const {name, link, items, database} of links.workspace) {
        test(`a frozen link comes back the same through a JSON file: ${name}`, async ({page}) => {
            await page.goto('/workspace/' + link);
            await waitForItems(page, items.length);
            const exported = await exportAs(page, /JSON/);
            expect(JSON.parse(exported.text)).toEqual({format: 'medsyntax-workspace', version: 1, database, items});
            // Into a new WORKSPACE.
            await page.goto('about:blank');
            await page.goto('/workspace/');
            await waitForItems(page, 1);
            await chooseFile(page, exported.name, exported.bytes);
            await answerImport(page, 'Import');
            await waitForItems(page, items.length);
            await expect.poll(async () => {
                const state = await linkState(page);
                return {items: state.items, database: state.database};
            }).toEqual({items, database});
        });
    }
});

test('a link with a database opens, exports and imports with it', async ({page}) => {
    await openWorkspace(page, [A, C]);
    await reopenWithLinkParams(page, {db: 'ovid'}, 2);
    const exported = await exportAs(page, /semicolons/);
    expect(exported.text).toContain(';Ovid\r\n');
    expect(exported.text).toContain('2;Both;1 AND 2;Ovid\r\n');
});
