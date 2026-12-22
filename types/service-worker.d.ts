// What site/sw.js and tools/remove-sw.js use of a service worker's global scope. The type checks have the DOM's
// types, not a worker's (lib webworker can't be in the same program as lib dom), so these few are written here.
// Types only: nothing here is published or run.

/** The global scope of a service worker: what our two workers use of it. */
interface ServiceWorkerScope {
    skipWaiting(): Promise<void>;
    clients: {claim(): Promise<void>};
    registration: ServiceWorkerRegistration;
}

/** The event of install and activate: the worker waits for the promise. */
interface ExtendableEvent extends Event {
    waitUntil(promise: Promise<unknown>): void;
}

/** The event of a request of a page: the worker may answer it. */
interface FetchEvent extends ExtendableEvent {
    readonly request: Request;
    respondWith(response: Response | Promise<Response>): void;
}
