// The service worker's list of files (site/sw.js): everything the pages can load, in site/ and in a published version
// (deploy/version-site.js): npm run unit-test

import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'site');
// Not loaded by a page: the worker itself, texts, and the builds of iframe-resizer we don't use
const notLoaded = /(^|\/)(sw\.js|LICENSE[^/]*|package\.json|[^/]*\.md|\.[^/]*)$|\.(min|cjs|esm)\.js$/;

// While the way out is in place (tools/remove-sw.js copied over site/sw.js), there is no list to check.
const read = (/** @type {string[]} */ ...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const removed = read('site', 'sw.js') === read('tools', 'remove-sw.js') && 'site/sw.js is tools/remove-sw.js';

/**
 * The list and the jQuery address of a worker
 * @param {string} folder
 * @returns {{files: string[], jquery: string}}
 */
function worker(folder) {
    const source = fs.readFileSync(path.join(folder, 'sw.js'), 'utf8');
    return vm.runInNewContext(source + '\n;({files, jquery})', {self: {addEventListener() {}}});
}

/** @param {string} folder */
function loadedFiles(folder) {
    return fs.readdirSync(folder, {recursive: true, encoding: 'utf8'})
        .map((file) => file.split(path.sep).join('/'))
        .filter((file) => fs.statSync(path.join(folder, file)).isFile() && !notLoaded.test(file));
}

/** @param {string} folder */
function assertListed(folder) {
    const files = [...worker(folder).files];
    assert.deepEqual(files.filter((file) => !file.endsWith('/')).sort(), loadedFiles(folder).sort());
    assert.ok(files.includes('./') && files.includes('workspace/'), 'the addresses of both pages');
}

test('the worker lists every file the pages load', {skip: removed}, () => {
    assertListed(site);
});

test('also in a published version', {skip: removed}, (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'medsyntax-'));
    t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
    const output = path.join(folder, 'published');
    execFileSync(process.execPath, [path.join(root, 'deploy', 'version-site.js'), output, '0123456789ab']);
    assertListed(output);
});

test('the worker caches the jQuery that both pages load first', {skip: removed}, () => {
    const {jquery} = worker(site);
    for (const page of ['index.html', 'workspace/index.html']) {
        const text = fs.readFileSync(path.join(site, page), 'utf8');
        assert.equal(text.match(/https:\/\/code\.jquery\.com\/[^"]+/)?.[0], jquery, page);
    }
});

// The way out must be deployable: on a copy of the repo, so site/ stays as it is.
test('a version with the way out in place can be published', (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'medsyntax-'));
    t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
    for (const part of ['deploy', 'site', 'tools']) {
        fs.cpSync(path.join(root, part), path.join(folder, part), {recursive: true});
    }
    fs.copyFileSync(path.join(folder, 'tools', 'remove-sw.js'), path.join(folder, 'site', 'sw.js'));
    const output = path.join(folder, 'published');
    execFileSync(process.execPath, [path.join(folder, 'deploy', 'version-site.js'), output, '0123456789ab']);
    assert.equal(fs.readFileSync(path.join(output, 'sw.js'), 'utf8'), read('tools', 'remove-sw.js'));
});
