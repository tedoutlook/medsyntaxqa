#!/usr/bin/env node
// Fuzzes one page with Bombadil's experimental `bombadil browser fuzz`: many short runs, 3 browsers at once, with
// swarm testing (each run turns a random set of actions off). Used by `npm run bombadil-fuzz` (EDITOR) and
// `npm run bombadil-fuzz-workspace` (WORKSPACE), and so by /.bombadil-fuzz and /.test-everything.
//
//   node tools/bombadil-fuzz.mjs editor|workspace [time per page, e.g. 30m; default 5m]
//
// Needs `npm start` running. Fuzzes in rounds of at most 10 minutes, each a fuzz of its own in
// bombadil-traces/<page>/round-<n>/ (git-ignored; the rounds of the last fuzz of that page are removed first). After
// each round it keeps only the traces of runs with a violation or an error: a run that passed leaves nothing. That
// keeps the disk use of a long fuzz to one round: an EDITOR trace is about 30 MB, about 1.6 GB per 10 minutes.
// Bombadil's own output (a screen that redraws itself) goes to fuzz.log in each round's folder; this script prints
// the summary.
//
// Fails (exit code 1) on any violation, any run that errored, a worker that crashed, or output it can't read; for
// the last two it keeps every trace of that round. Fuzz traces don't replay with --reproduce or
// `bombadil browser shrink` (a trial in December 2026: both diverged), so inspect a failing one with
// `npx bombadil browser inspect <trace>`.

import {spawnSync} from 'node:child_process';
import {closeSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const server = 'http://127.0.0.1:8080';

// Per page: where it starts, where exploration may go, its spec (the same as for npm run bombadil and
// bombadil-workspace), and how long one run lasts.
// WORKSPACE runs are longer: their first seconds go to loading the items, and a Reload can take 12 seconds.
const pages = {
    editor: {name: 'EDITOR', path: '/index.html', allow: '/index.html*', spec: 'bombadil/editor.spec.ts', run: 30},
    workspace: {name: 'WORKSPACE', path: '/workspace/', allow: '/workspace/*', spec: 'bombadil/workspace.spec.ts', run: 60},
};
// Browsers at once. 4 gave a browser that didn't start and a screenshot that timed out (10 cores, 16 GB).
const parallelism = 3;
// The longest round, in seconds
const roundLimit = 10 * 60;

const [pageKey, time = '5m'] = process.argv.slice(2);
const timeMatch = /^([1-9][0-9]*)([smhd])$/.exec(time);
if (!Object.hasOwn(pages, pageKey) || !timeMatch) {
    console.error('Usage: node tools/bombadil-fuzz.mjs editor|workspace [time, e.g. 30m]');
    process.exit(2);
}
const page = pages[/** @type {keyof typeof pages} */ (pageKey)];
/** @type {Record<string, number>} */
const unitSeconds = {s: 1, m: 60, h: 3600, d: 86400};
const total = Number(timeMatch[1]) * unitSeconds[timeMatch[2]];
if (total < page.run) {
    console.error(`Fuzz the ${page.name} for at least ${page.run}s: one run lasts that long.`);
    process.exit(2);
}

try {
    const response = await fetch(server + page.path);
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }
} catch (error) {
    console.error(`The site doesn't answer at ${server}${page.path} (${/** @type {Error} */ (error).message}): start it with npm start first.`);
    process.exit(2);
}

const traces = join(root, 'bombadil-traces', pageKey);
rmSync(traces, {recursive: true, force: true});

// What Bombadil printed at the end of a fuzz: the summary is in the last screen it drew (after its last clear
// screen, if it drew any) and what it printed after it. Lines of its log (WARN, ERROR) are left out.
/** @param {string} text */
function readSummary(text) {
    const last = text.slice(Math.max(0, text.lastIndexOf('\x1b[2J'))).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
    const lines = last.split('\n').filter((line) => !/^\[[0-9TZ:.-]+ +[A-Z]+ /.test(line));
    const heading = lines.findIndex((line) => line.startsWith('Violated properties'));
    /** @type {{property: string, runs: number[]}[]} */
    const violated = [];
    for (const line of heading === -1 ? [] : lines.slice(heading + 1)) {
        const match = /^(\w+): ([0-9, ]+)$/.exec(line.trim());
        if (match) {
            violated.push({property: match[1], runs: match[2].split(',').map((run) => Number(run.trim()))});
        }
    }
    return {
        finished: lines.find((line) => line.startsWith('Fuzzing finished')) ?? null,
        violated,
        errored: lines.map((line) => /^\s+run ([0-9]+): (.*)$/.exec(line)).filter((match) => match !== null)
            .map((match) => ({run: Number(match[1]), error: match[2]})),
        panicked: lines.filter((line) => /panicked/.test(line)).map((line) => line.trim()),
    };
}

/**
 * One round: a fuzz of its own. Returns whether it passed, after removing the traces of the runs that passed.
 * @param {number} round
 * @param {number} seconds
 * @returns {boolean}
 */
function fuzzRound(round, seconds) {
    const folder = join(traces, `round-${round}`);
    mkdirSync(folder, {recursive: true});
    const log = join(folder, 'fuzz.log');
    console.log(`Round ${round}: ${seconds}s. Output: ${log}`);
    const output = openSync(log, 'w');
    const result = spawnSync(join(root, 'node_modules', '.bin', 'bombadil'), [
        'browser', 'fuzz', '--headless', '--width', '1920', '--height', '1080',
        '--parallelism', String(parallelism), '--swarm',
        '--time-limit-fuzz', `${seconds}s`, '--time-limit-run', `${page.run}s`,
        '--allow-url', server + page.allow,
        '--output-path', join(folder, 'run.bin'), '--output-path-overwrite',
        server + page.path, page.spec,
    ], {cwd: root, stdio: ['ignore', output, output]});
    closeSync(output);
    if (result.error) {
        console.log(`Bombadil didn't start: ${result.error.message}. Run npm install?`);
        return false;
    }

    const {finished, violated, errored, panicked} = readSummary(readFileSync(log, 'utf8'));
    const failingRuns = new Set([...violated.flatMap(({runs}) => runs), ...errored.map(({run}) => run)]);
    // A worker that crashed names no run, and output that can't be read names none: then every trace is kept. So
    // also when Bombadil failed but its summary names no failing run (a summary in a form this script doesn't read).
    const unexplained = result.status !== 0 && failingRuns.size === 0;
    const keepAll = finished === null || result.status === null || panicked.length > 0 || unexplained;
    const passed = !keepAll && result.status === 0 && failingRuns.size === 0;
    if (!keepAll) {
        for (const file of readdirSync(folder)) {
            const match = /^run-([0-9]+)\.bin$/.exec(file);
            if (match && !failingRuns.has(Number(match[1]))) {
                rmSync(join(folder, file));
            }
        }
    }

    console.log('  ' + (finished ?? 'Bombadil ended without its summary: read the log.'));
    for (const {property, runs} of violated) {
        console.log(`  Violated: ${property} in run ${runs.join(', ')}`);
    }
    for (const {run, error} of errored) {
        console.log(`  Run ${run} errored: ${error}`);
    }
    for (const line of panicked) {
        console.log('  ' + line);
    }
    if (keepAll) {
        console.log(`  Every trace of this round is kept in ${folder}.`);
    } else if (failingRuns.size > 0) {
        console.log('  Traces kept:');
        for (const run of [...failingRuns].sort((a, b) => a - b)) {
            console.log(`    npx bombadil browser inspect ${join(folder, `run-${run}.bin`)}`);
        }
    }
    console.log(`  Bombadil exit code: ${result.status ?? result.signal}. ${passed ? 'Passed' : 'Failed'}`);
    return passed;
}

console.log(`Fuzzing the ${page.name} for ${time}, ${parallelism} browsers at once, runs of ${page.run}s.`);
let passed = true;
let round = 0;
for (let left = total; left >= page.run; left -= roundLimit) {
    round += 1;
    // A rest shorter than one run is added to this round.
    const seconds = left - roundLimit < page.run ? left : roundLimit;
    passed = fuzzRound(round, seconds) && passed;
    if (seconds === left) {
        break;
    }
}
console.log(passed ? 'PASSED' : 'FAILED');
process.exit(passed ? 0 : 1);
