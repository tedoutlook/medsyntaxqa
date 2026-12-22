// The service worker (site/sw.js): the site keeps working when the connection is lost. Every test has its own server,
// on a copy of site/ or on a published version of it, so it can stop it, freeze it or change what it serves. All other
// tests block service workers (playwright.config.js).

import {type ChildProcess, execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {Page, TestInfo} from '@playwright/test';
import {expect, test} from './base-test';
import {emptyItemInput, enterQuery, itemQuery, openHeaderSection, queryBox, waitForItems, workspaceItem} from './helpers';

test.use({serviceWorkers: 'allow'});

const root = path.join(__dirname, '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const removed = read('site', 'sw.js') === read('tools', 'remove-sw.js');
let server: ChildProcess | undefined;

test.afterEach(() => {
    server?.kill('SIGKILL');
    server = undefined;
});

/** Serves a folder on a port of this worker's own. Returns the address. */
async function serve(testInfo: TestInfo, folder: string): Promise<string> {
    const port = 8100 + testInfo.parallelIndex;
    server = spawn(process.execPath, [path.join(root, 'server.js')],
        {env: {...process.env, PORT: String(port), SITE_ROOT: folder}, stdio: 'ignore'});
    const address = `http://127.0.0.1:${port}/`;
    await expect.poll(() => fetch(address).then((response) => response.status, () => 0)).toBe(200);
    return address;
}

async function loseConnection() {
    const stopped = new Promise((resolve) => server!.once('exit', resolve));
    server!.kill('SIGKILL');
    await stopped;
}

function copyOfSite(testInfo: TestInfo): string {
    const folder = testInfo.outputPath('site');
    fs.cpSync(path.join(root, 'site'), folder, {recursive: true});
    return folder;
}

/** Puts a published version (deploy/version-site.js) in the served folder, in place of what was there. */
function publish(testInfo: TestInfo, version: string): string {
    const folder = testInfo.outputPath('published');
    fs.rmSync(folder, {recursive: true, force: true});
    execFileSync(process.execPath, [path.join(root, 'deploy', 'version-site.js'), folder, version]);
    return folder;
}

/** The worker takes over a page only once it has cached every file. */
const waitForWorker = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null);

const addItemAfter = (page: Page, n: number) => workspaceItem(page, n).locator('[data-part="add"]').click();

async function openCachedWorkspace(page: Page, address: string) {
    await page.goto(address + 'workspace/');
    await waitForItems(page, 1);
    await waitForWorker(page);
}

async function expectItemsToWork(page: Page) {
    // Not enterItemQuery: it imports from scripts/, which a published version has under another name.
    await emptyItemInput(page, 0).click();
    await emptyItemInput(page, 0).fill('asthma AND child');
    await emptyItemInput(page, 0).press('Enter');
    await expect.poll(() => itemQuery(page, 0)).toBe('asthma AND child');
    await addItemAfter(page, 0);
    await waitForItems(page, 2);
    await workspaceItem(page, 0).locator('[data-part="duplicate"]').click();
    await waitForItems(page, 3);
    await workspaceItem(page, 0).locator('[data-part="down"]').click();
    await waitForItems(page, 3);
    await page.reload();
    // The empty item is dropped on a reload; the query and its copy stay.
    await waitForItems(page, 2);
    expect(await itemQuery(page, 1)).toBe('asthma AND child');
}

test.describe('with the service worker', () => {
    test.skip(removed, 'site/sw.js is tools/remove-sw.js');

    test('offline, items can be added, duplicated and moved, and the WORKSPACE reloaded', async ({page}, testInfo) => {
        await openCachedWorkspace(page, await serve(testInfo, copyOfSite(testInfo)));
        await loseConnection();
        await expectItemsToWork(page);
    });

    test('offline, a WORKSPACE exports and imports', async ({page}, testInfo) => {
        await openCachedWorkspace(page, await serve(testInfo, copyOfSite(testInfo)));
        await loseConnection();
        await page.reload();
        await waitForItems(page, 1);
        await openHeaderSection(page);
        await page.getByRole('button', {name: 'Export…', exact: true}).click();
        const [download] = await Promise.all([page.waitForEvent('download'),
            page.locator('#export-dialog').getByRole('button', {name: 'Export', exact: true}).click()]);
        expect(fs.readFileSync((await download.path())!, 'utf8')).toContain('Number;Title;Query;Database');
        await page.locator('#import-file').setInputFiles({name: 'strategy.csv', mimeType: 'text/csv',
            buffer: Buffer.from('Title;Query\r\nX;asthma AND child\r\n')});
        await page.locator('#import-dialog').getByRole('button', {name: 'Import', exact: true}).click();
        await waitForItems(page, 1);
        await expect.poll(() => itemQuery(page, 0)).toBe('asthma AND child');
    });

    test('offline, a published version keeps working too', async ({page}, testInfo) => {
        await openCachedWorkspace(page, await serve(testInfo, publish(testInfo, 'aaaaaaaaaaaa')));
        await loseConnection();
        await expectItemsToWork(page);
    });

    test('offline, the EDITOR opened directly reloads', async ({page}, testInfo) => {
        await page.goto(await serve(testInfo, copyOfSite(testInfo)) + 'index.html');
        await waitForWorker(page);
        await enterQuery(page, 'asthma AND child');
        await expect.poll(() => page.url()).toContain('query=');
        await loseConnection();
        await page.reload();
        await expect(queryBox(page)).toHaveValue('asthma AND child');
    });

    // A published version, as on the website: only its pages wait for the network, its other files are from the cache.
    test('a connection that hangs does not stop a reload', async ({page}, testInfo) => {
        await openCachedWorkspace(page, await serve(testInfo, publish(testInfo, 'aaaaaaaaaaaa')));
        // Frozen: connections are accepted, and nothing answers.
        server!.kill('SIGSTOP');
        await page.reload();
        await waitForItems(page, 1);
    });

    test('a new version shows at once, and an open tab of the old one keeps working offline', async ({page, context}, testInfo) => {
        const address = await serve(testInfo, publish(testInfo, 'aaaaaaaaaaaa'));
        await openCachedWorkspace(page, address);
        publish(testInfo, 'bbbbbbbbbbbb');
        const newTab = await context.newPage();
        await newTab.goto(address + 'workspace/');
        await waitForItems(newTab, 1);
        await expect(newTab.locator('#item-list iframe')).toHaveAttribute('src', /index-bbbbbbbbbbbb\.html/);
        await expect.poll(() => newTab.evaluate(() => caches.keys())).toEqual(['medsyntax-aaaaaaaaaaaa', 'medsyntax-bbbbbbbbbbbb']);
        await loseConnection();
        await addItemAfter(page, 0);
        await waitForItems(page, 2);
        await expect(page.locator('#item-list iframe').first()).toHaveAttribute('src', /index-aaaaaaaaaaaa\.html/);
    });
});

test('tools/remove-sw.js takes the worker and its caches away', async ({page}, testInfo) => {
    const folder = copyOfSite(testInfo);
    await openCachedWorkspace(page, await serve(testInfo, folder));
    fs.copyFileSync(path.join(root, 'tools', 'remove-sw.js'), path.join(folder, 'sw.js'));
    await page.reload();
    await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([]);
    await page.reload();
    await waitForItems(page, 1);
});
