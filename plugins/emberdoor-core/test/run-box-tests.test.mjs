// M152 · scripts/run-box-tests.mjs: a command that tested nothing never passes.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { proofOf } from '../../../scripts/lib/box-proof.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'run-box-tests.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-box-'));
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

describe('a file holds only when the runner says that it reached its end', () => {
  const late = "const wait = () => new Promise((r) => setTimeout(r, 300));\n";
  const never = "test('never reached', () => { throw new Error('no'); });";
  is('code under test ends the process while a test waits: 2', `${late}test('a', () => {}); test('b', async () => { setImmediate(() => process.exit(0)); await wait(); }); ${never}`, 2, /1 test ran.*could not measure/);
  is('the file ends the process between two tests, so that the second is never announced: 2', `${late}await test('a', () => {}); await wait(); process.exit(0); ${never}`, 2, /1 test ran.*could not measure/);
  is('the process ends at once inside a test: 2', `test('a', () => {}); test('b', () => { process.exit(0); }); ${never}`, 2, /could not measure/);
  is('a hook of the file throws after the tests: 1', "import { after } from 'node:test'; test('a', () => {}); after(() => { throw new Error('no'); });", 1, /1 failed/);
  is('a hook of a suite throws after its tests: 2', "import { after } from 'node:test'; describe('s', () => { test('a', () => {}); after(() => { throw new Error('no'); }); });", 2, /could not measure/);
  is('the body of a suite throws: 2', "test('a', () => {}); describe('s', () => { throw new Error('no'); });", 2, /could not measure/);

  test('the file that did not reach its end is named, and not the good one', () => {
    const good = file("test('a', () => {});");
    const cut = file(`${late}await test('a', () => {}); await wait(); process.exit(0);`);
    const r = box(good, cut);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, new RegExp(`not run to its end: .*${path.basename(cut)}`));
    assert.doesNotMatch(r.all, new RegExp(`not run to its end: .*${path.basename(good)}`));
  });
});

// The cases above need several of these rules at once on this version of Node, so each one is asked alone here.
describe('each part of the proof is needed by itself', () => {
  const [one, two] = ['one.test.mjs', 'two.test.mjs'].map((f) => path.join(dir, f));
  const passed = (f) => ({ file: f, name: 'a', top: true, suite: false, failed: false, skipped: false });
  const summary = (f, count) => ({ file: f, success: true, passed: count });
  const run = (edit = () => {}) => {
    const r = { status: 0, results: [passed(one), passed(two)], summaries: [summary(one, 1), summary(two, 1), summary(null, 2)] };
    edit(r);
    return proofOf([one, two], r);
  };
  const spoiled = {
    'the runner did not exit with 0': (r) => { r.status = null; },
    'no summary of one file': (r) => { r.summaries.splice(1, 1); },
    'two summaries of one file': (r) => { r.summaries.push(summary(two, 1)); },
    'the summary of one file says no': (r) => { r.summaries[1].success = false; },
    'no summary of the whole run': (r) => { r.summaries.pop(); },
    'the summary of the whole run says no': (r) => { r.summaries[2].success = false; },
    'the summary counts a test that was not seen': (r) => { r.summaries[1].passed = 2; },
    // Node 22 answers so when the body or a hook of a suite throws, and the tests in it may never have been declared.
    'a suite failed, and every summary is good': (r) => { r.results.push({ ...passed(two), name: 's', suite: true, failed: true }); },
    'one test proves nothing':(r) => { r.results.push({ ...passed(two), skipped: true }); },
    'one file ran nothing, and its summary agrees': (r) => { r.results.pop(); r.summaries[1].passed = 0; },
    'nothing was written at all': (r) => { Object.assign(r, { results: [], summaries: [] }); },
  };

  test('a whole one is 0', () => assert.deepEqual(run(), { ran: 2, skipped: 0, failed: 0, empty: [], cut: [], code: 0 }));
  for (const [name, edit] of Object.entries(spoiled)) test(`${name}: 2`, () => assert.equal(run(edit).code, 2));
  test('a failed test is 1, whatever else is missing', () => assert.equal(run((r) => { r.results[0].failed = true; r.summaries = []; }).code, 1));
});

describe('a test that is expected to fail proves nothing', () => {
  // Node has the option since 24.14. An older runner ignores it, and the test simply fails: 1, which is no pass either.
  const known = typeof test.expectFailure === 'function';
  const says = (summary) => (known ? [2, summary] : [1, /1 failed/]);
  is('among others', "test('a', () => {}); test('b', { expectFailure: true }, () => { throw new Error('no'); });", ...says(/1 test ran, 1 skipped/));
  is('alone', "test('b', { expectFailure: true }, () => { throw new Error('no'); });", ...says(/0 tests ran, 1 skipped/));
});

describe('a test that never ends', () => {
  const pids = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(Number) : []);
  const lives = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  async function until(what, ms = 20_000) {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (what()) return true;
    return false;
  }
  /** A file that starts a program of its own, writes both numbers down, and then runs `body`. */
  function endless(body) {
    const list = path.join(dir, `pids-${n}`);
    const f = file(`import fs from 'node:fs'; import { spawn } from 'node:child_process';
      test('good', () => {});
      test('never ends', async () => {
        const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
        fs.writeFileSync(${JSON.stringify(list)}, process.pid + '\\n' + child.pid + '\\n');
        ${body}
      });`);
    return { f, started: () => pids(list) };
  }
  const waits = 'await new Promise(() => { setInterval(() => {}, 1000); });';
  async function noneLeft(started) {
    assert.equal(started.length, 2, 'the file wrote both numbers down');
    assert.ok(await until(() => !started.some(lives), 5000), `still there: ${started.filter(lives)}`);
  }

  for (const [name, body] of [['waits', waits], ['never gives the processor back', 'for (;;) ;']]) {
    test(`is stopped at the time limit with what it started, and proves nothing: 2 (${name})`, async () => {
      const { f, started } = endless(body);
      const r = box('--limit', '3', f);
      assert.equal(r.code, 2, r.all);
      assert.match(r.last, /could not measure: time limit of 3 s/);
      await noneLeft(started());
    });
  }

  // Windows ends a program at once, with no signal that it could answer.
  for (const signal of ['SIGTERM', 'SIGINT']) {
    test(`stops with the script, on ${signal}`, { skip: process.platform === 'win32' && 'no signals there' }, async () => {
      const { f, started } = endless(waits);
      const child = spawn(process.execPath, [SCRIPT, f], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] });
      let out = '';
      child.stdout.on('data', (d) => { out += d; });
      const closed = new Promise((r) => { child.on('close', r); });
      assert.ok(await until(() => started().length === 2), 'the test began');
      child.kill(signal);
      assert.equal(await closed, 2, out);
      assert.match(out, new RegExp(`could not measure: stopped by ${signal}`));
      await noneLeft(started());
    });
  }

  test('a limit that is no whole number of seconds is refused, and nothing is run', () => {
    const f = file("test('a', () => {});");
    for (const args of [['--limit'], ['--limit', f], ['--limit', '0', f], ['--limit', '-1', f], ['--limit', '1.5', f], ['--limit', '9999999', f]]) {
      const r = box(...args);
      assert.deepEqual([r.code, /1 test ran/.test(r.all)], [2, false], args.join(' '));
    }
    assert.equal(box('--limit', '60', f).code, 0);
  });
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
