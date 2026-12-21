// Uses of unit/code-map-fixture/'s modules by a test, through withModule as in playwright/helpers.ts, for
// unit/code-map.test.js: what tools/code-map/extract.mjs makes of them. Never run.

const counter = 'core/count.js';

withModule(page, 'core/count.js', '({onlyTestsCallMe}) => onlyTestsCallMe()');
withModule(frame, counter, `async ({onlyTestsRead: renamed, count = null}) => renamed + ${1}`);
withModule(page, 'core/' + 'twice.js', '({twice}) => twice(1)'); // a module the test can't read: not counted
