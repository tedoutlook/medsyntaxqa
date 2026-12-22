#!/usr/bin/env node
// npm run code-map: writes code-map/index.html (git-ignored), an interactive map of our own scripts in site/scripts/
// (without third-party/): modules, functions with their signatures, every call with its arguments, the imports, and
// the messages and direct calls between the WORKSPACE and its items, with findings for refactoring. The data comes
// from tools/code-map/extract.mjs, the page from tools/code-map/page.html, with Cytoscape.js (a dev dependency)
// inlined, so the page is one file that loads nothing else. Open it from disk.
//
//   node tools/code-map/build.mjs [output file; default code-map/index.html]

import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {extract} from './extract.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const output = resolve(process.argv[2] ?? join(root, 'code-map', 'index.html'));

/** @type {Awaited<ReturnType<typeof extract>> & {commit?: string | null}} */
const data = await extract({root: join(root, 'site', 'scripts'), testDirs: [join(root, 'playwright')]});
try {
    data.commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
} catch (error) {
    data.commit = null;
}

const require = createRequire(import.meta.url);
const cytoscape = readFileSync(join(dirname(require.resolve('cytoscape')), 'cytoscape.min.js'), 'utf8');
// Inside a <script>, "</script" or "<!--" would end or change it: JSON escapes < as \u003c.
const json = JSON.stringify(data).replace(/</g, '\\u003c');
const page = readFileSync(join(here, 'page.html'), 'utf8')
    .replace('/*CYTOSCAPE*/', () => cytoscape.replace(/<\/script/gi, '<\\/script'))
    .replace('/*DATA*/', () => json);

mkdirSync(dirname(output), {recursive: true});
writeFileSync(output, page);

const count = (/** @type {string} */ kind) => data.edges.filter((e) => e.kind === kind).length;
const f = data.findings;
console.log(`Code map: ${relative(process.cwd(), output)}
  ${data.modules.length} modules, ${data.nodes.filter((n) => n.kind === 'function').length} functions, ` +
    `${data.imports.length} imports
  ${count('call')} calls, ${count('ref')} passed as values, ${count('message')} message links, ` +
    `${count('direct')} direct calls, ${count('guess')} guessed
  findings: ${f.cycles.length} import cycles, ${f.crossLayer.length} cross-layer, ` +
    `${f.unusedExports.length} exports nobody imports, ${f.testOnlyExports.length} only tests read, ${f.uncalled.length} functions nobody calls, ` +
    `${f.unresolved.length} unresolved calls`);
