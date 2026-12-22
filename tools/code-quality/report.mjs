// Prints the code-quality metrics of our own scripts (tools/code-quality/metrics.mjs): npm run code-quality, skill
// /.code-quality. Reads site/scripts/ of the working tree, without third-party/.
//
//   npm run code-quality                       summary, the functions over a limit, the top 10 per metric
//   npm run code-quality -- --compare main     the same, plus what changed against a commit, branch or tag
//   npm run code-quality -- --top 20           a longer top list
//   npm run code-quality -- --json             all the data as JSON (with --compare: before, after and changes)
//
// Exit code 0 whatever the metrics say: it measures, it doesn't gate.

import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {limits, measureFolder, metricNames, overLimits, summarise} from './metrics.mjs';

/** @import {FunctionMetrics, MetricName} from './metrics.mjs' */
/** @typedef {ReturnType<typeof summarise>} Summary */

const folder = 'site/scripts';

/** @param {string[]} argv */
function parseArgs(argv) {
    /** @type {{compare: string | null, top: number, json: boolean}} */
    const options = {compare: null, top: 10, json: false};
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--compare') {
            options.compare = argv[++i];
        } else if (argv[i] === '--top') {
            options.top = Number(argv[++i]);
        } else if (argv[i] === '--json') {
            options.json = true;
        } else {
            throw new Error(`Unknown argument: ${argv[i]}`);
        }
    }
    return options;
}

const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, {encoding: 'utf8'}).trim();

/**
 * site/scripts/ as it is at a commit, measured from a temporary copy.
 * @param {string} ref
 */
function measureAt(ref) {
    const dir = mkdtempSync(join(tmpdir(), 'code-quality-'));
    try {
        // Through a file, not a buffer: execFileSync holds at most 1 MiB of output, and the archive (with
        // third-party/) is already close to that.
        const archive = join(dir, 'scripts.tar');
        execFileSync('git', ['archive', '--output', archive, ref, folder]);
        execFileSync('tar', ['-x', '-f', archive, '-C', dir]);
        return measureFolder(join(dir, folder));
    } finally {
        rmSync(dir, {recursive: true, force: true});
    }
}

const key = (/** @type {FunctionMetrics} */ f) => `${f.file}::${f.name}`;

/**
 * A function whose metrics changed: [before, after] per metric.
 * @typedef {{file: string, name: string, line: number} & Record<MetricName, [number, number]>} ChangedFunction
 */

/**
 * What changed between two measurements, matched by file and name (not by line).
 * @param {FunctionMetrics[]} before
 * @param {FunctionMetrics[]} after
 */
export function compare(before, after) {
    const old = new Map(before.map((f) => [key(f), f]));
    const now = new Map(after.map((f) => [key(f), f]));
    /** @type {ChangedFunction[]} */
    const changed = [];
    for (const [k, f] of now) {
        const was = old.get(k);
        if (was && metricNames.some((metric) => was[metric] !== f[metric])) {
            changed.push({file: f.file, name: f.name, line: f.line,
                .../** @type {Record<MetricName, [number, number]>} */ (
                    Object.fromEntries(metricNames.map((metric) => [metric, [was[metric], f[metric]]])))});
        }
    }
    return {
        added: after.filter((f) => !old.has(key(f))),
        removed: before.filter((f) => !now.has(key(f))),
        changed: changed.sort((a, b) => (b.cognitive[1] - b.cognitive[0]) - (a.cognitive[1] - a.cognitive[0])),
    };
}

const number = (/** @type {number} */ n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** @param {Array<Array<string | number>>} rows */
function table(rows) {
    const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => String(row[column]).length)));
    return rows.map((row) => row.map((cell, column) => column < 2
        ? String(cell).padEnd(widths[column]) : String(cell).padStart(widths[column])).join('  ')).join('\n');
}

const functionRow = (/** @type {FunctionMetrics} */ f) => [f.file + ':' + f.line, f.name, ...metricNames.map((metric) => f[metric])];
const header = ['where', 'function', ...metricNames];

/**
 * @param {Summary} summary
 * @param {Summary | null} before
 */
function summaryTable(summary, before) {
    /** @type {Array<Array<string | number>>} */
    const rows = [['', '', 'total', 'mean', 'median', 'max', `over limit`, 'limit']];
    for (const metric of metricNames) {
        const s = summary[metric];
        const delta = (/** @type {keyof Summary[MetricName]} */ field) => (before ? ` (${signed(s[field] - before[metric][field])})` : '');
        rows.push([metric, '', number(s.total) + delta('total'), number(s.mean) + delta('mean'),
            number(s.median), number(s.max) + delta('max'), s.overLimit + delta('overLimit'), limits[metric]]);
    }
    return table(rows);
}

/** @param {number} n */
function signed(n) {
    const text = number(Math.abs(n));
    return n > 0 ? `+${text}` : n < 0 ? `-${text}` : '±0';
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    const after = measureFolder(folder);
    const before = options.compare ? measureAt(options.compare) : null;
    const changes = before ? compare(before, after) : null;

    if (options.json) {
        console.log(JSON.stringify({commit: git('rev-parse', '--short', 'HEAD'), limits,
            summary: summarise(after), functions: after,
            ...(before ? {compare: options.compare, before: summarise(before), changes} : {})}, null, 1));
        return;
    }

    const dirty = git('status', '--porcelain', '--', folder) ? ' (with uncommitted changes)' : '';
    console.log(`Code quality of ${folder}/ at ${git('rev-parse', '--short', 'HEAD')}${dirty}: `
        + `${after.length} functions in ${new Set(after.map((f) => f.file)).size} files`
        + (before ? `, against ${options.compare} (${before.length} functions)` : '') + '\n');
    console.log(summaryTable(summarise(after), before && summarise(before)) + '\n');

    const over = overLimits(after);
    console.log(`Over a limit (${over.length}), worst cognitive complexity first:`);
    console.log(over.length ? table([[...header, 'over'], ...over.map((f) => [...functionRow(f), f.over.join(',')])])
        : '(none)');
    for (const metric of metricNames) {
        const top = [...after].sort((a, b) => b[metric] - a[metric]).slice(0, options.top);
        console.log(`\nTop ${top.length} by ${metric}:`);
        console.log(table([header, ...top.map(functionRow)]));
    }

    if (changes) {
        console.log(`\nAgainst ${options.compare}: ${changes.changed.length} changed, ${changes.added.length} new, `
            + `${changes.removed.length} removed`);
        if (changes.changed.length) {
            console.log('\nChanged (before→after), biggest rise in cognitive complexity first:');
            console.log(table([header, ...changes.changed.map((f) => [f.file + ':' + f.line, f.name,
                ...metricNames.map((metric) => f[metric][0] === f[metric][1]
                    ? f[metric][1] : `${f[metric][0]}→${f[metric][1]}`)])]));
        }
        for (const [label, list] of /** @type {Array<[string, FunctionMetrics[]]>} */ (
            [['New', changes.added], ['Removed', changes.removed]])) {
            if (list.length) {
                console.log(`\n${label}:`);
                console.log(table([header, ...list.map(functionRow)]));
            }
        }
    }
}

if (import.meta.url === `file://${process.argv[1]}`) {
    main();
}
