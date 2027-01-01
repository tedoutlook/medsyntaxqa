// The service worker: the site keeps working when the connection is lost, also after a reload
// (product-development/OFFLINE-CACHING.md). Both pages register it (scripts/infra/offline.js).
//
// - At install it caches every file in `files`, one cache per version. A file the pages load must be in that list:
//   unit/service-worker.test.js checks it.
// - A file with the version in its name never changes: from the cache first.
// - Any other file of the site: from the network, and from the cache after an error (also a server error, 5xx) or
//   networkWait ms.
// - Matomo, in matomo/ on www.medsyntax.org (product-development/MATOMO.md), is left alone.
// - Nothing is added to a cache later, so each cache holds the files of one version only.
// - The caches of the last cachedVersions versions stay, for tabs that are still open.
//
// deploy/version-site.js stamps the version and renames the paths. To get rid of the worker: tools/remove-sw.js.

const version = 'dev';
const cachePrefix = 'medsyntax-';
const cacheName = cachePrefix + version;
const cachedVersions = 11; // as many as the deploy keeps online: the new one and the last 10 (deploy/build.sh)
const networkWait = 3000;
const jqueryWait = 10000;
const jquery = 'https://code.jquery.com/jquery-3.6.0.js';
// The commit in a name (deploy/version-site.js): scripts-<version>/, style-<version>.css, index-<version>.html
const versionedName = /-[0-9a-f]{12}[./]/;

const files = [
    './',
    'workspace/',
    'iframe.css',
    'index.html',
    'medsyntax_demo_1.gif',
    'privacy.html',
    'scripts/core/clean-query.js',
    'scripts/core/parser.js',
    'scripts/core/rules/ambiguous-operators.js',
    'scripts/core/rules/brackets.js',
    'scripts/core/rules/database-syntax.js',
    'scripts/core/rules/double-operator.js',
    'scripts/core/rules/index.js',
    'scripts/core/rules/misplaced-operator.js',
    'scripts/core/rules/quotes.js',
    'scripts/core/tokenizer.js',
    'scripts/databases.js',
    'scripts/editor/color-mode.js',
    'scripts/editor/editor.js',
    'scripts/editor/help-image.js',
    'scripts/editor/item-database.js',
    'scripts/editor/item-keyboard.js',
    'scripts/editor/item-references.js',
    'scripts/editor/item.js',
    'scripts/editor/link-state.js',
    'scripts/editor/main.js',
    'scripts/editor/menu.js',
    'scripts/editor/unfinished-edit.js',
    'scripts/hosts/standalone-host.js',
    'scripts/hosts/workspace-host.js',
    'scripts/infra/clipboard.js',
    'scripts/infra/direct-calls.js',
    'scripts/infra/offline.js',
    'scripts/infra/protocol.js',
    'scripts/infra/timing-marks.js',
    'scripts/infra/url-state.js',
    'scripts/infra/usage.js',
    'scripts/privacy/main.js',
    'scripts/references.js',
    'scripts/third-party/iframe-resizer/js/iframeResizer.contentWindow.js',
    'scripts/third-party/iframe-resizer/js/iframeResizer.js',
    'scripts/third-party/jquery/jquery-3.6.0.js',
    'scripts/third-party/lucide/icons/arrow-down.svg',
    'scripts/third-party/lucide/icons/arrow-up.svg',
    'scripts/third-party/lucide/icons/check.svg',
    'scripts/third-party/lucide/icons/chevron-down.svg',
    'scripts/third-party/lucide/icons/chevron-up.svg',
    'scripts/third-party/lucide/icons/copy-plus.svg',
    'scripts/third-party/lucide/icons/copy.svg',
    'scripts/third-party/lucide/icons/eraser.svg',
    'scripts/third-party/lucide/icons/files.svg',
    'scripts/third-party/lucide/icons/pencil.svg',
    'scripts/third-party/lucide/icons/plus.svg',
    'scripts/third-party/lucide/icons/trash-2.svg',
    'scripts/third-party/lucide/icons/x.svg',
    'scripts/third-party/lzstring.js',
    'scripts/ui/render-tree.js',
    'scripts/ui/scope-editor.js',
    'scripts/ui/warnings-view.js',
    'scripts/workspace/color-mode.js',
    'scripts/workspace/examples.js',
    'scripts/workspace/header-section.js',
    'scripts/workspace/import-export.js',
    'scripts/workspace/item-list.js',
    'scripts/workspace/item-loading.js',
    'scripts/workspace/load-queue.js',
    'scripts/workspace/main.js',
    'scripts/workspace/unfinished-edit.js',
    'scripts/workspace/view-mode.js',
    'scripts/workspace/wip-notice.js',
    'scripts/workspace/workspace-file.js',
    'scripts/workspace/workspace.js',
    'style.css',
    'workspace/index.html',
    'workspace/style.css',
];
// The page the WORKSPACE of a published version loads in its items
if (version !== 'dev') {
    files.push('index-' + version + '.html');
}

/** self, as the service worker it is (types/service-worker.d.ts). */
const worker = /** @type {ServiceWorkerScope & typeof self} */ (/** @type {unknown} */ (self));

worker.addEventListener('install', (event) => {
    worker.skipWaiting();
    /** @type {ExtendableEvent} */ (event).waitUntil(cacheFiles());
});

worker.addEventListener('activate', (event) => {
    /** @type {ExtendableEvent} */ (event).waitUntil(Promise.all([worker.clients.claim(), removeOldCaches()]));
});

worker.addEventListener('fetch', (fetchEvent) => {
    const event = /** @type {FetchEvent} */ (fetchEvent);
    const request = event.request;
    if (request.method !== 'GET') {
        return;
    }
    const url = new URL(request.url);
    if (url.href.startsWith(new URL('./matomo/', worker.location.href).href)) {
        return;
    }
    const ofSite = url.href.startsWith(new URL('./', worker.location.href).href);
    if (request.url === jquery || (ofSite && versionedName.test(url.pathname))) {
        event.respondWith(fromCacheFirst(request));
    } else if (ofSite) {
        event.respondWith(fromNetworkFirst(request));
    }
});

async function cacheFiles() {
    const existed = await caches.has(cacheName);
    const cache = await caches.open(cacheName);
    try {
        // Past the browser's HTTP cache, which can still hold a file of the version before
        await cache.addAll(files.map((file) => new Request(file, {cache: 'reload'})));
    } catch (error) {
        // An empty cache would count as one of the cachedVersions. One that was there belongs to the worker in use.
        if (!existed) {
            await caches.delete(cacheName);
        }
        throw error;
    }
    // Without the CDN the pages still have their own copy of jQuery, so this may fail.
    try {
        await cache.add(new Request(jquery, {mode: 'cors', credentials: 'omit',
            signal: AbortSignal.timeout(jqueryWait)}));
    } catch (error) {
        console.warn('jQuery from the CDN is not cached: ' + error);
    }
}

// caches.keys() gives them oldest first.
async function removeOldCaches() {
    const others = (await caches.keys()).filter((name) => name.startsWith(cachePrefix) && name !== cacheName);
    const tooMany = Math.max(0, others.length - (cachedVersions - 1));
    await Promise.all(others.slice(0, tooMany).map((name) => caches.delete(name)));
}

/**
 * The cached file, from this version first. ignoreSearch: an item is index.html?ws=<id>.
 * @param {Request} request
 * @returns {Promise<Response | undefined>}
 */
async function fromCache(request) {
    const options = {ignoreSearch: true, ignoreVary: true};
    const own = await (await caches.open(cacheName)).match(request, options);
    return own || caches.match(request, options);
}

/**
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function fromCacheFirst(request) {
    return (await fromCache(request)) || fetch(request);
}

/**
 * A connection can hang instead of failing, so the network gets networkWait ms. Without a cached file, we wait on.
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function fromNetworkFirst(request) {
    const network = fetch(request);
    /** @type {Promise<undefined>} */
    const wait = new Promise((resolve) => setTimeout(resolve, networkWait));
    const answer = await Promise.race([network.catch(() => undefined), wait]);
    // A server error is no answer either, if we have the file.
    if (answer && answer.status < 500) {
        return answer;
    }
    return (await fromCache(request)) || answer || network;
}
