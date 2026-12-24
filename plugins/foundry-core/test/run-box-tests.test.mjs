// M152 · scripts/run-box-tests.mjs: a command that tested nothing never passes.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'run-box-tests.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-box-'));
after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

let n = 0;
/** A test file with this body; `test` and `describe` are imported unless it is raw. */
function file(body, raw = false) {
  const f = path.join(dir, `case-${n += 1}.test.mjs`);
  fs.writeFileSync(f, raw ? body : `import { test, describe } from 'node:test';\n${body}\n`);
  return f;
}
const box = (...args) => boxWith({}, ...args);
const boxWith = (env, ...args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, last: r.stdout.trim().split('\n').at(-1), all: r.stdout + r.stderr };
};
const is = (name, body, code, summary, raw) => test(name, () => {
  const r = box(file(body, raw));
  assert.equal(r.code, code, r.all);
  assert.match(r.last, summary);
});

describe('exit codes, with the number of tests and of skipped ones', () => {
  is('tests that pass: 0', "test('a', () => {}); describe('s', () => { test('b', () => {}); });", 0, /2 tests ran, 0 skipped, 0 failed: the box holds/);
  is('a test that fails: 1', "test('a', () => {}); test('b', () => { throw new Error('no'); });", 1, /2 tests ran, 0 skipped, 1 failed/);
  is('an empty file: 2', '', 2, /0 tests ran, 0 skipped.*could not measure/, true);
  is('a script with no test in it: 2', "import 'node:assert';", 2, /0 tests ran/, true);
  is('a suite with no test in it: 2', "describe('s', () => {});", 2, /0 tests ran/);
  is('one test skipped among others: 2', "test('a', () => {}); test('b', { skip: true }, () => {});", 2, /1 test ran, 1 skipped/);
  is('a skip decided while running, in a subtest: 2', "test('a', async (t) => { await t.test('b', (x) => x.skip('not here')); });", 2, /1 skipped/);
  is('a skipped suite, which the runner does not count: 2', "test('a', () => {}); describe('s', { skip: true }, () => { test('b', () => {}); });", 2, /1 test ran, 1 skipped/);
  is('a test marked to do: 2', "test('a', () => {}); test('b', { todo: true }, () => {});", 2, /1 skipped/);
  is('a failure and a skip: the failure wins, 1', "test('a', { skip: true }, () => {}); test('b', () => { throw new Error('no'); });", 1, /1 failed/);
  is('a file that crashes: 1', "throw new Error('crash');", 1, /failed/, true);
});

describe('what was asked', () => {
  test('one empty file among good ones is could-not-measure, and is named', () => {
    const empty = file('', true);
    const r = box(file("test('a', () => {});"), empty);
    assert.equal(r.code, 2, r.all);
    assert.ok(r.all.includes(path.basename(empty)), r.all);
  });

  test('options for Node in the environment do not choose which tests run', () => {
    const f = file("test('easy', () => {}); test('hard', () => { throw new Error('no'); });");
    const r = boxWith({ NODE_OPTIONS: '--test-name-pattern=easy' }, f);
    assert.equal(r.code, 1, r.all);
    assert.match(r.last, /2 tests ran, 0 skipped, 1 failed/);
  });

  test('a file that is not there, no file and an option: 2, and nothing is run', () => {
    for (const args of [['missing.test.mjs'], [], ['--test-name-pattern=x', file("test('a', () => {});")]]) assert.equal(box(...args).code, 2, args.join(' '));
  });
});
