// The type check (npm run typecheck) as a unit test, so the edit hook and the pre-commit hook catch a type error:
// our JavaScript with its JSDoc types, strict, through the TypeScript compiler, with tsconfig.site.json (the site's
// scripts, browser libraries) and tsconfig.node.json (the unit tests, tools/, deploy/, server.js,
// playwright.config.js). Each error is listed with its file, line and message.

import assert from 'node:assert/strict';
import test from 'node:test';
import {dirname, join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// The files checked so far (paths from the repository root, or folders ending in /), while the types are added
// layer by layer. Errors in other files are not reported yet.
const checkedSoFar = ['types/', 'site/'];
// Never checked: unmodified upstream code (CLAUDE.md). The unit tests import lzstring.js, which brings it into the
// program, and only a comment in the file itself could keep tsc from checking it.
const neverChecked = ['site/scripts/third-party/'];

/** @param {string} file A path from the repository root. */
function isChecked(file) {
    const listed = (/** @type {string} */ path) => path.endsWith('/') ? file.startsWith(path) : file === path;
    return checkedSoFar.some(listed) && !neverChecked.some(listed);
}

/**
 * The type errors of one config, as readable lines.
 * @param {string} configName A tsconfig file at the repository root.
 * @returns {string[]}
 */
function typeErrors(configName) {
    const configPath = join(root, configName);
    const {config, error} = ts.readConfigFile(configPath, ts.sys.readFile);
    if (error) {
        return [ts.flattenDiagnosticMessageText(error.messageText, '\n')];
    }
    const parsed = ts.parseJsonConfigFileContent(config, ts.sys, root, undefined, configPath);
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    return [...parsed.errors, ...ts.getPreEmitDiagnostics(program)].flatMap((diagnostic) => {
        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
        if (!diagnostic.file) {
            return [message];
        }
        const file = relative(root, diagnostic.file.fileName);
        if (!isChecked(file)) {
            return [];
        }
        const {line, character} = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
        return [`${file}:${line + 1}:${character + 1} ${message}`];
    });
}

for (const configName of ['tsconfig.site.json', 'tsconfig.node.json']) {
    test(`no type errors (${configName})`, () => {
        const errors = [...new Set(typeErrors(configName))];
        assert.deepEqual(errors, [], `${errors.length} type errors:\n${errors.join('\n')}`);
    });
}
