/** The script that records the test count names the tests that failed (site/scripts/refresh-test-count.mjs). */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { failedTests, summary } from '../../../site/scripts/refresh-test-count.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-refresh-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** Real output of the Node that runs this test, not a sample typed by hand. */
function tapOf(source) {
  const file = path.join(tmp, `t${fs.readdirSync(tmp).length}.test.mjs`);
  fs.writeFileSync(file, source);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { encoding: 'utf8', env }).stdout;
}
const HEAD = "import { test, describe } from 'node:test'; import assert from 'node:assert/strict';\n";

describe('refresh-test-count', () => {
  test('names each failing test with its place and error, and not the group around it', () => {
    const tap = tapOf(`${HEAD}describe('group', () => {\n  test('inner one', () => assert.equal(1, 2, 'one is not two'));\n  test('fine', () => {});\n});\ntest('last # one', () => { throw new Error('boom'); });\n`);
    const failed = failedTests(tap);
    assert.deepEqual(failed.map((f) => f.name), ['inner one', 'last # one'], tap);
    assert.match(failed[0].place, /\.test\.mjs:3:\d+$/);
    assert.match(failed[0].error, /one is not two/);
    assert.match(failed[1].error, /boom/);
    assert.equal(summary(tap, 'fail'), 2);
  });
  test('names a file that breaks before its first test', () => {
    const failed = failedTests(tapOf('throw new Error("cannot load");\n'));
    assert.equal(failed.length, 1);
    assert.match(failed[0].name, /\.test\.mjs$/);
  });
  test('a clean run has no names, and output with no summary has no count', () => {
    const tap = tapOf(`${HEAD}test('fine', () => {});\n`);
    assert.deepEqual(failedTests(tap), []);
    assert.equal(summary(tap, 'pass'), 1);
    assert.equal(summary('nothing here', 'pass'), null);
  });
});
