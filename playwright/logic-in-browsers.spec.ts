// @ts-check
import {test, expect, type Page} from './base-test';
import {withModule} from './helpers';
import databaseCases from '../unit/cases/databases.json';
import editorCases from '../unit/cases/editor.json';
import referenceCases from '../unit/cases/references.json';
import workspaceFileCases from '../unit/cases/workspace-files.json';
import {
    databaseResult, editorResult, expectedDatabaseResult, expectedEditorResult, expectedPart, expectedReferencesResult,
    expectedWorkspaceFileResult, referencesResult, workspaceFileResult,
} from '../unit/cases/results.js';

// The cases of the unit tests (unit/cases/) in every browser: Node runs them in one JavaScript engine only, and the
// checks depend on regular expressions, which each browser runs in its own (and the reading of files on its own
// TextDecoder). All cases of a file in one page, so this
// takes four page loads per browser. What the page does with the results is tested in the other specs.

const modules = ['core/clean-query.js', 'core/parser.js', 'core/rules/index.js', 'databases.js', 'references.js',
    'workspace/workspace-file.js'];

/** The result of every case, from the modules the EDITOR itself runs. getResult is sent to the page as text. */
async function resultsInPage(page: Page, getResult: Function, cases: object[]): Promise<any[]> {
    await page.goto('/index.html');
    return withModule(page, modules[0], `async (first) => {
        const others = await Promise.all(${JSON.stringify(modules.slice(1))}.map((name) => import('/scripts/' + name)));
        const exported = Object.assign({}, first, ...others);
        const getResult = ${getResult.toString()};
        return ${JSON.stringify(cases)}.map((one) => getResult(exported, one));
    }`);
}

for (const {name, cases, getResult, getExpected} of [
    {name: 'clean-up, parser and syntax rules', cases: editorCases, getResult: editorResult, getExpected: expectedEditorResult},
    {name: 'checks per database', cases: databaseCases, getResult: databaseResult, getExpected: expectedDatabaseResult},
    {name: 'references between items', cases: referenceCases, getResult: referencesResult, getExpected: expectedReferencesResult},
    {name: 'reading WORKSPACE files', cases: workspaceFileCases, getResult: workspaceFileResult,
        getExpected: expectedWorkspaceFileResult},
] as {name: string, cases: any[], getResult: Function, getExpected: (one: any) => any}[]) {
    test(`the unit test cases give the same results in this browser: ${name}`, async ({page}) => {
        const results = await resultsInPage(page, getResult, cases);
        expect(results).toHaveLength(cases.length);
        cases.forEach((one, n) => {
            const expected = getExpected(one);
            expect.soft(expectedPart(results[n], expected), JSON.stringify(one.query ?? one.name)).toEqual(expected);
        });
    });
}
