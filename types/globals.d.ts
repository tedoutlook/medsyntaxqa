// The globals our scripts use from the classic scripts in the pages' heads (site/scripts/third-party/), for the type
// check only (npm run typecheck): never loaded by a page or published. jQuery's types come from @types/jquery.
// Only the calls we use are declared.

/** LZString (site/scripts/third-party/lzstring.js): compression of the state in links. */
// var, not const: the unit tests put it on globalThis, as the page's classic script does.
declare var LZString: {
    compressToEncodedURIComponent(text: string): string;
    /** null (or '') for a value that isn't valid. */
    decompressFromEncodedURIComponent(value: string): string | null;
};

/** iframe-resizer's parent script (site/scripts/third-party/iframe-resizer/), in the WORKSPACE. */
declare function iframeResize(
    options: {license: string; log: boolean; onResized?: (data: unknown) => void},
    target: HTMLIFrameElement,
): unknown;

interface HTMLIFrameElement {
    /** Set by iframeResize on the iframes it sizes. */
    iFrameResizer?: {resize(): void};
}

interface Window {
    /** An item's direct calls (site/scripts/infra/direct-calls.js: offerItem). */
    medsyntaxItemCalls?: Readonly<import('../site/scripts/infra/direct-calls.js').ItemCalls>;
    /** The WORKSPACE's direct calls (offerWorkspace). */
    medsyntaxWorkspaceCalls?: Readonly<import('../site/scripts/infra/direct-calls.js').WorkspaceCalls>;
}
