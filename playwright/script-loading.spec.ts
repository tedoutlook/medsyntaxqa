// @ts-check
import {readdirSync, readFileSync} from 'node:fs';
import {posix} from 'node:path';
import {test, expect, type Page, type Route} from './base-test';
import {itemBox, itemFrame, itemQuery, linkQueries, queryBox, target, titleField, waitForItems, withModule, workspaceItem}
    from './helpers';

// How the EDITOR and the WORKSPACE load their scripts: each page has one entry module (main.js) that imports the rest.
// The network decides in which order the files arrive, and the user can be faster than all of them. Neither may make a
// difference. These tests hold, delay, reorder and fail the files themselves, so they don't depend on luck.

const scripts = 'site/scripts';
// Loaded by the classic script tags in the head of the WORKSPACE; not modules
const classic = ['workspace/color-mode.js', 'workspace/view-mode.js', 'workspace/header-section.js'];

/** Every module that `entry` imports, directly or not, itself included: paths in site/scripts/. */
function modulesOf(entry: string, found = new Set<string>()): string[] {
    if (!found.has(entry)) {
        found.add(entry);
        const source = readFileSync(posix.join(scripts, entry), 'utf8');
        for (const [, path] of source.matchAll(/^import [^;]*?from '(.+)';$/gm)) {
            modulesOf(posix.join(posix.dirname(entry), path), found);
        }
    }
    return [...found];
}

const editorModules = modulesOf('editor/main.js');
const workspaceModules = modulesOf('workspace/main.js');
const privacyModules = modulesOf('privacy/main.js');

/** The same numbers on every run: a failing order can be run again. */
function randomNumbers(seed: number) {
    let state = seed;
    return (below: number) => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return Math.floor(state / 2147483648 * below);
    };
}

const ownScripts = /\/scripts\/(?!third-party\/).+\.js$/;
const moduleOf = (route: Route) => new URL(route.request().url()).pathname.replace('/scripts/', '');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Every file of ours arrives after delay(path) ms. */
async function delayScripts(page: Page, delay: (path: string) => number) {
    await page.route(ownScripts, async (route) => {
        await wait(Math.max(0, delay(moduleOf(route)))); // below 0: not in the list of modules
        await route.continue().catch(() => {}); // the page is gone
    });
}

/** Hold one file until release(). */
async function holdScript(page: Page, path: string) {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/scripts/' + path, async (route) => {
        await held;
        await route.continue();
    });
    return release;
}

let pageErrors: string[];

test.beforeEach(({page}) => {
    pageErrors = [];
    page.on('pageerror', (error) => {
        // WebKit's notice about iframe-resizer and the reference chips, also without any delay: nothing is lost.
        if (!error.message.startsWith('ResizeObserver loop')) {
            pageErrors.push(error.message);
        }
    });
});

test.afterEach(() => {
    expect(pageErrors).toEqual([]);
});

// Links, made in an empty page with only LZString. Not in the EDITOR: WebKit keeps the modules it preloads there in
// memory and doesn't request them again, so a test could no longer hold or fail them.
async function makeLinks(page: Page, items: {title: string, query: string}[]) {
    await page.addScriptTag({path: 'site/scripts/third-party/lzstring.js'});
    return page.evaluate((list) => {
        const pack = (window as any).LZString.compressToEncodedURIComponent;
        const states = list.map(({title, query}) =>
            new URLSearchParams({querytitle: pack(title), query: pack(query)}).toString());
        return {
            editor: '/index.html?' + states[0],
            workspace: '/workspace/?' + states.map((state, n) =>
                String(n).padStart(9, '0') + 'iframequery=' + pack(state)).join('&'),
        };
    }, items);
}

const items = [
    {title: 'A', query: '(heart OR lung) AND aa'},
    {title: 'B', query: 'bb'},
    {title: 'C', query: '#1 OR #2'},
];

async function expectEditorStarted(page: Page) {
    await expect(queryBox(page)).toHaveValue(items[0].query);
    await expect(target(page).locator('.brackets')).toHaveCount(1);
    await expect(page).toHaveTitle('MedSyntax: A');
    // The buttons and the box have their handlers.
    await page.getByRole('button', {name: 'menu'}).click();
    await expect(page.locator('#menu-dropdown')).toBeVisible();
    await page.locator('#clear-button').click();
    await expect(queryBox(page)).toHaveValue('');
    await queryBox(page).pressSequentially('x OR y');
    await expect(target(page).locator('.term')).toHaveCount(2);
}

async function expectWorkspaceStarted(page: Page) {
    await waitForItems(page, items.length);
    for (const [n, {title, query}] of items.entries()) {
        await expect(titleField(page, n)).toHaveValue(title);
        expect(await itemQuery(page, n)).toBe(query);
        expect(await itemFrame(page, n).locator('html').evaluate(() => 'medsyntaxItemCalls' in window)).toBe(true);
    }
    // Both messages of the WORKSPACE arrived: the item's state, and its references
    await expect(itemFrame(page, 2).locator('.drawn-ref:not(.has-problem)')).toHaveText(['#1', '#2']);
    await expect.poll(() => linkQueries(page)).toEqual(items.map(({query}) => query));
}

test('every script of ours is a module that a page imports, or a classic script in the head', () => {
    const all = readdirSync(scripts, {recursive: true}).map((file) => String(file).replaceAll('\\', '/'))
        .filter((file) => file.endsWith('.js') && !file.startsWith('third-party/'));
    expect([...new Set([...editorModules, ...workspaceModules, ...privacyModules, ...classic])].sort()).toEqual(all.sort());
    const tags = (html: string) => [...readFileSync(html, 'utf8').matchAll(/<script ([^>]*)src="[./]*scripts\/([^"]+)"/g)]
        .map(([, attributes, path]) => ({path, module: attributes.includes('type="module"')}))
        .filter(({path}) => !path.startsWith('third-party/'));
    expect(tags('site/index.html')).toEqual([{path: 'editor/main.js', module: true}]);
    expect(tags('site/privacy.html')).toEqual([{path: 'privacy/main.js', module: true}]);
    expect(tags('site/workspace/index.html')).toEqual([
        ...classic.map((path) => ({path, module: false})), {path: 'workspace/main.js', module: true}]);
});

test('each page preloads exactly the modules it imports', () => {
    const preloads = (html: string) => [...readFileSync(html, 'utf8').matchAll(/<link rel="modulepreload" href="([^"]+)"/g)]
        .map(([, href]) => posix.relative(scripts, posix.join(posix.dirname(html), href))).sort();
    expect(preloads('site/index.html')).toEqual([...editorModules].sort());
    expect(preloads('site/workspace/index.html')).toEqual([...workspaceModules].sort());
    expect(preloads('site/privacy.html')).toEqual([...privacyModules].sort());
});

test.describe('Files that arrive in another order', () => {
    const orders: [string, (modules: string[]) => (path: string) => number][] = [
        ['the last import first', (modules) => (path) => (modules.length - modules.indexOf(path)) * 10],
        ['the first import first', (modules) => (path) => modules.indexOf(path) * 10],
        ...[1, 2, 3].map((seed): [string, () => () => number] => [`random order ${seed}`, () => {
            const random = randomNumbers(seed);
            return () => random(250);
        }]),
    ];
    for (const [name, delays] of orders) {
        test(`EDITOR: ${name}`, async ({page}) => {
            const {editor} = await makeLinks(page, items);
            await delayScripts(page, delays(editorModules));
            await page.goto(editor);
            await expectEditorStarted(page);
        });

        // Also the items against each other: in a random order each item gets its own delays.
        test(`WORKSPACE: ${name}`, async ({page}) => {
            const {workspace} = await makeLinks(page, items);
            await delayScripts(page, delays([...new Set([...workspaceModules, ...editorModules])]));
            await page.goto(workspace);
            await expectWorkspaceStarted(page);
        });
    }
});

// Which module runs first depends on who imports whom first. A module that uses another one while it is being imported
// breaks in some of those orders (with no import cycles, unit/import-cycles.test.js, an import always runs first).
test.describe('Modules that run in another order', () => {
    async function startWith(page: Page, entry: string, first: string) {
        const source = readFileSync(posix.join(scripts, entry), 'utf8');
        const path = posix.relative(posix.dirname(entry), first);
        await page.route('**/scripts/' + entry, (route) => route.fulfill({contentType: 'text/javascript',
            body: `import '${path.startsWith('.') ? path : './' + path}';\n${source}`}));
    }

    test('EDITOR and item: any module can be the first', async ({page}) => {
        test.slow();
        const {editor} = await makeLinks(page, items);
        for (const first of editorModules.filter((path) => path !== 'editor/main.js')) {
            await startWith(page, 'editor/main.js', first);
            await page.goto(editor);
            await expect(target(page).locator('.brackets'), first).toHaveCount(1);
            await page.goto(editor.replace('?', '?ws=1&'));
            expect(await page.evaluate(() => 'medsyntaxItemCalls' in window), first).toBe(true);
            expect(pageErrors, first).toEqual([]);
            await page.unroute('**/scripts/editor/main.js');
        }
    });

    test('WORKSPACE: any module can be the first', async ({page}) => {
        test.slow();
        for (const first of workspaceModules.filter((path) => path !== 'workspace/main.js')) {
            await startWith(page, 'workspace/main.js', first);
            await page.goto('/workspace/');
            await waitForItems(page, 1);
            expect(pageErrors, first).toEqual([]);
            await page.unroute('**/scripts/workspace/main.js');
        }
    });
});

test.describe('EDITOR: a user who is faster than the modules', () => {
    test('what was typed stays, and is shown once they have loaded', async ({page}) => {
        const release = await holdScript(page, 'core/tokenizer.js');
        await page.goto('/index.html', {waitUntil: 'commit'});
        await page.locator('#query-title1').fill('My title');
        await queryBox(page).pressSequentially('(heart OR lung)');
        await expect(target(page)).toBeEmpty();
        release();
        await expect(target(page).locator('.term')).toHaveCount(2);
        await expect(page).toHaveTitle('MedSyntax: My title');
        await expect(queryBox(page)).toBeFocused();
        // It goes on where it was.
        await queryBox(page).pressSequentially(' AND x');
        await expect(queryBox(page)).toHaveValue('(heart OR lung) AND x');
        await expect(target(page).locator('.term')).toHaveCount(3);
    });

    test('the query of the link wins from what was typed', async ({page}) => {
        const {editor} = await makeLinks(page, items);
        const release = await holdScript(page, 'core/tokenizer.js');
        await page.goto(editor, {waitUntil: 'commit'});
        await queryBox(page).pressSequentially('x');
        release();
        await expect(target(page).locator('.brackets')).toHaveCount(1);
        await expect(queryBox(page)).toHaveValue(items[0].query);
    });

    test('buttons do nothing yet, without errors, and work afterwards', async ({page}) => {
        const release = await holdScript(page, 'editor/main.js');
        await page.goto('/index.html', {waitUntil: 'commit'});
        await page.getByRole('button', {name: 'menu'}).click();
        await page.locator('#demo-button').click();
        await page.locator('#clear-button').click();
        await expect(queryBox(page)).toHaveValue('');
        release();
        // Set at the end of the start-up
        await expect(page).toHaveTitle('MedSyntax: ');
        await page.locator('#demo-button').click();
        await expect(target(page).locator('.brackets').first()).toBeVisible();
    });
});

test.describe('WORKSPACE and its items: who is ready first', () => {
    test('an item is ready before its load event, and the WORKSPACE before the item starts', async ({page}) => {
        const {workspace} = await makeLinks(page, items);
        // In every frame, before its own scripts
        await page.addInitScript(() => {
            if (window.parent === window) {
                return;
            }
            // Each is offered complete, or not at all (unit/direct-calls.test.js).
            (window as any).workspaceWasReady = 'medsyntaxWorkspaceCalls' in window.parent;
            window.addEventListener('load', () => {
                (window as any).readyAtLoad = 'medsyntaxItemCalls' in window;
            }, true);
        });
        const random = randomNumbers(4);
        await delayScripts(page, () => random(150));
        await page.goto(workspace);
        await expectWorkspaceStarted(page);
        for (const n of items.keys()) {
            expect(await itemFrame(page, n).locator('html').evaluate(() =>
                [(window as any).workspaceWasReady, (window as any).readyAtLoad])).toEqual([true, true]);
        }
        // So no item had to load again.
        expect(await withModule(page, 'workspace/workspace.js', '({items}) => items.map((item) => item.repairs)'))
            .toEqual([0, 0, 0]);
    });

    test('the modules of the WORKSPACE arrive last: its items still get everything', async ({page}) => {
        const {workspace} = await makeLinks(page, items);
        const release = await holdScript(page, 'workspace/workspace.js');
        await page.goto(workspace, {waitUntil: 'commit'});
        await expect(page.locator('#add-first-item')).toBeVisible();
        await page.locator('#add-first-item').click(); // does nothing yet
        await expect(page.locator('#item-list li')).toHaveCount(0);
        release();
        await expectWorkspaceStarted(page);
    });

    test('the view and the theme are there before the modules', async ({page}) => {
        await page.addInitScript(() => localStorage.setItem('medsyntaxqa-color-mode', 'dark'));
        const release = await holdScript(page, 'workspace/main.js');
        await page.goto('/workspace/?view=minimal', {waitUntil: 'commit'});
        await expect(page.locator('#item-list')).toBeAttached();
        await expect(page.locator('html')).toHaveAttribute('data-view', 'minimal');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        release();
        await waitForItems(page, 1);
        await expect(itemFrame(page, 0).locator('html')).toHaveAttribute('data-theme', 'dark');
    });

    test('an action on an item that is still loading waits for it', async ({page}) => {
        const {workspace} = await makeLinks(page, items);
        const release = await holdScript(page, 'editor/item.js');
        await page.goto(workspace, {waitUntil: 'commit'});
        await workspaceItem(page, 0).locator('[data-part=clear]').click();
        await workspaceItem(page, 1).locator('[data-part=edit]').click();
        release();
        await waitForItems(page, 3);
        await expect(itemBox(page, 1)).toBeFocused();
        await expect.poll(() => linkQueries(page)).toEqual(['', 'bb', '#1 OR #2']);
    });

    // The one window in which a loading item takes text: an empty item, before its "Loading…" cover shows after 300 ms
    // (workspace/item-loading.js). The clock holds that window open: a held module alone lets the cover come.
    test('what was typed in an empty item that is still loading stays', async ({page}) => {
        await page.clock.install({time: new Date('2026-01-01T00:00:00')});
        await page.clock.pauseAt(new Date('2026-01-01T00:00:10'));
        const release = await holdScript(page, 'editor/item.js');
        await page.goto('/workspace/', {waitUntil: 'commit'});
        await itemBox(page, 0).click();
        await itemBox(page, 0).pressSequentially('heart OR lung');
        await expect(workspaceItem(page, 0).locator('.item-loading')).toBeHidden();
        release();
        // The start-up ends with the look of an item (hosts/workspace-host.js); its load event follows at once.
        await expect(itemFrame(page, 0).locator('body.ws-iframe-body')).toBeAttached();
        await page.clock.resume();
        await waitForItems(page, 1);
        await expect(itemFrame(page, 0).locator('#medsyntax-target1 .term')).toHaveCount(2);
        // The box stays open under the user's hands.
        await expect(itemBox(page, 0)).toBeFocused();
        await itemBox(page, 0).pressSequentially(' OR x');
        await expect.poll(() => linkQueries(page)).toEqual(['heart OR lung OR x']);
    });

    test('a button for an item whose modules fail: the item loads again, and then does it', async ({page}) => {
        const {workspace} = await makeLinks(page, items);
        let release = () => {};
        const held = new Promise<void>((resolve) => { release = resolve; });
        // The module fails until this item loads again. Not only for this item: WebKit makes one request for a preloaded
        // module that several items need.
        let loads = 0;
        // The item's address is ../index.html?ws=1#<its state>; a request has no #.
        page.on('request', (request) => {
            const url = new URL(request.url());
            if (url.pathname.endsWith('/index.html') && url.searchParams.get('ws') === '1') {
                loads++;
            }
        });
        await page.route('**/scripts/editor/item.js', async (route) => {
            await held;
            await (loads < 2 ? route.abort() : route.continue());
        });
        await page.goto(workspace, {waitUntil: 'commit'});
        await workspaceItem(page, 1).locator('[data-part=edit]').click();
        release();
        await expect.poll(() => loads).toBeGreaterThan(1);
        await expectWorkspaceStarted(page);
        await expect(itemBox(page, 1)).toBeFocused();
    });
});
