// The way out when the service worker (site/sw.js) causes trouble. Copy this file over site/sw.js and deploy: it
// takes the worker's place in every browser, deletes its caches and unregisters itself. The pages keep registering it,
// which does no harm. It has no fetch handler, so everything comes from the network again.

/** self, as the service worker it is (types/service-worker.d.ts). */
const worker = /** @type {ServiceWorkerScope & typeof self} */ (/** @type {unknown} */ (self));

worker.addEventListener('install', () => worker.skipWaiting());

worker.addEventListener('activate', (event) => {
    /** @type {ExtendableEvent} */ (event).waitUntil((async () => {
        const names = (await caches.keys()).filter((name) => name.startsWith('medsyntax-'));
        await Promise.all(names.map((name) => caches.delete(name)));
        await worker.registration.unregister();
    })());
});
