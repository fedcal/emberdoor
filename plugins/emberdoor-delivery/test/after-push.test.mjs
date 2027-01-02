// M153 · the record is on the remote, and then something goes wrong in this clone: the report and the checks say that, and not
// "an unexpected error" or that nothing was written.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { run } from '../lib/cli.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { releaseFacts, sha, taskFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

/** A task that is not merged yet, and whose tests have not all run. */
const open = () => taskFacts((t) => { t.changes[0].merged = null; t.tests = t.tests.filter((one) => one.kind !== 'functional'); });
const LATE = { status: null, stdout: Buffer.alloc(0), error: Object.assign(new Error('spawnSync git ETIMEDOUT'), { code: 'ETIMEDOUT' }) };
const noteOf = (root) => path.join(root, '.git', 'emberdoor-delivery-fetched.json');
const NOT_NOTED = 'the record is on the remote, and this clone did not note where it is: ';
const NOTHING = 'nothing of this run was written: ';
/** What the report says of the push: how often something was sent, and what came of it. */
const pushesIn = (r) => r.calls.filter((c) => c.operation === 'record.push').map((c) => [c.attempts, c.outcome]);

/** git as it is until `command` ran the first time; then `next(args)` can answer in its place. */
function afterwards(command, next) {
  let has = false;
  return (program, args, options) => {
    const r = (has && next(args)) || spawnSync(program, args, options);
    has ||= args.includes(command);
    return r;
  };
}
/** What goes wrong in this clone once the record was pushed. */
const TROUBLE = {
  'git does not say in time which settings there are': { spawn: () => afterwards('push', (args) => args.includes('--list') && LATE), says: /spawnSync git ETIMEDOUT$/ },
  'git is not there any more': { spawn: () => afterwards('push', (args) => args.includes('--list') && { ...LATE, error: Object.assign(new Error('spawnSync git ENOENT'), { code: 'ENOENT' }) }), says: /ENOENT$/ },
  'the note is a file that cannot be written': {
    spawn: (root) => afterwards('push', () => { fs.rmSync(noteOf(root), { recursive: true, force: true }); fs.mkdirSync(noteOf(root), { recursive: true }); return null; }),
    says: /emberdoor-delivery-fetched\.json/,
  },
};

describe('after the push', () => {
  for (const [what, { spawn, says }] of Object.entries(TROUBLE)) {
    test(`${what}: exit 2, the record is on the remote, and that is said`, async () => {
      p = await platform({ tasks: { 'ORD-142': open() }, releases: { 'r-7': releaseFacts() } });
      const root = p.clone();
      p.state.checks[sha('two')] = { conclusion: 'success', summary: 'of another run' };
      const r = await reconcile(p.ctx(root, { spawn: spawn(root) }), { task: 'ORD-142' });
      assert.deepEqual([r.exitCode, r.verdict], [2, 'could-not-measure'], JSON.stringify(r));
      assert.ok(r.reason.startsWith(NOT_NOTED), r.reason);
      assert.match(r.reason, says);
      assert.deepEqual(pushesIn(r), [[1, 'ok']], 'the push itself went well');
      assert.equal(r.record.tip, git(p.remote, ['rev-parse', 'refs/heads/emberdoor/delivery']));
      const [subject] = r.subjects;
      const written = Object.keys(p.record()).filter((file) => /ORD-142/.test(file) && !/result/.test(file));
      assert.ok(written.length > 0);
      assert.deepEqual([subject.state !== null, subject.added.length], [true, written.length], 'what is on the remote is shown as the record');
      const check = p.state.checks[sha('two')];
      assert.equal(check.conclusion, 'pending', 'a yes that is not proven is taken away');
      assert.doesNotMatch(check.summary, /could not write the record/);
      assert.match(check.summary, new RegExp(`^${subject.state}`), 'it says what the record says');
    });
  }

  test('the command says it too, and not "an unexpected error"', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    fs.mkdirSync(noteOf(root));
    const said = [];
    const { env, http } = p.ctx(root);
    const code = await run(['reconcile', '--release', 'r-7', '--json'], { root, kernel, env, http, out: (text) => said.push(text), errOut: (text) => said.push(text) });
    assert.equal(code, 2);
    assert.doesNotMatch(said.join(''), /unexpected/);
  });
});

test('the record was read and its place cannot be noted: that is said, also by a command that only reads', async () => {
  p = await platform({ releases: { 'r-7': releaseFacts() } });
  assert.equal((await reconcile(p.ctx(p.clone()), { release: 'r-7' })).exitCode, 0);
  const root = p.clone();
  fs.mkdirSync(noteOf(root));
  const r = await verifyLedger(p.ctx(root), { fetch: true });
  assert.deepEqual([r.exitCode, r.verdict, r.reason?.startsWith(NOT_NOTED)], [2, 'could-not-measure', true], JSON.stringify(r));
});

test('there is no record yet and that cannot be noted: nobody says that there is one', async () => {
  p = await platform({ releases: { 'r-7': releaseFacts() } });
  const root = p.clone();
  fs.mkdirSync(noteOf(root));
  const r = await reconcile(p.ctx(root), { release: 'r-7' });
  assert.deepEqual([r.exitCode, r.verdict], [2, 'could-not-measure'], JSON.stringify(r));
  assert.ok(r.reason.startsWith(`${NOTHING}the remote has no record yet, and this clone did not note that: `), r.reason);
  assert.deepEqual([p.record(), pushesIn(r)], [{}, []]);
});

describe('the record on the remote is not of this run, and its place cannot be noted', () => {
  const RECORD = 'refs/heads/emberdoor/delivery';
  /** Another run is faster at the push number `at`, and from then on the note cannot be written. The pushes before it are lost on the way. */
  const faster = (root, at = 1) => {
    let count = 0;
    return (program, args, options) => {
      if (!args.includes('push')) return spawnSync(program, args, options);
      count += 1;
      if (count < at) return { status: 128, stdout: Buffer.alloc(0) };
      const tree = git(p.remote, ['hash-object', '-w', '-t', 'tree', '--stdin']);
      git(p.remote, ['update-ref', RECORD, git(p.remote, ['-c', 'user.name=t', '-c', 'user.email=t@example.org', 'commit-tree', tree, '-m', 'of another run'])]);
      fs.rmSync(noteOf(root), { recursive: true, force: true });
      fs.mkdirSync(noteOf(root));
      return spawnSync(program, args, options);
    };
  };

  test('from the start: nothing is sent, and it says that nothing of this run was written', async () => {
    p = await platform({ tasks: { 'ORD-142': open() }, releases: { 'r-7': releaseFacts() } });
    assert.equal((await reconcile(p.ctx(p.clone()), { release: 'r-7' })).exitCode, 0);
    const before = p.record();
    const root = p.clone();
    fs.mkdirSync(noteOf(root));
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, r.verdict, r.reason.startsWith(NOTHING + NOT_NOTED)], [2, 'could-not-measure', true], r.reason);
    assert.deepEqual([p.record(), pushesIn(r)], [before, []]);
  });

  test('another run was faster: it says that nothing of this run was written', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    const r = await reconcile(p.ctx(root, { spawn: faster(root) }), { release: 'r-7' });
    assert.deepEqual([r.exitCode, r.verdict, r.reason.startsWith(NOTHING + NOT_NOTED)], [2, 'could-not-measure', true], r.reason);
    assert.deepEqual([p.record(), pushesIn(r)], [{}, [[1, 'could-not-measure']]]);
  });

  test('another run was faster after a push without an answer: nobody says that nothing was written', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    const r = await reconcile(p.ctx(root, { spawn: faster(root, 2) }), { release: 'r-7' });
    assert.deepEqual([r.exitCode, r.reason.startsWith(NOT_NOTED), pushesIn(r)], [2, true, [[2, 'could-not-measure']]], r.reason);
  });
});

describe('the answer of the push was lost', () => {
  /** The push arrives, and git does not say so; then the remote is not asked in time. */
  const lost = () => {
    let isLost = false;
    return (program, args, options) => {
      if (isLost && args.includes('--list')) return LATE;
      const r = spawnSync(program, args, options);
      if (!args.includes('push')) return r;
      isLost = true;
      return { ...r, status: 128, stdout: Buffer.alloc(0) };
    };
  };
  test('and the settings cannot be told after it: nobody says that the record was not written', async () => {
    p = await platform({ tasks: { 'ORD-142': open() } });
    const root = p.clone();
    p.state.checks[sha('two')] = { conclusion: 'success', summary: 'of another run' };
    const r = await reconcile(p.ctx(root, { spawn: lost() }), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, r.verdict, r.reason], [2, 'could-not-measure', 'the remote did not say whether the push arrived'], JSON.stringify(r));
    assert.ok(Object.keys(p.record()).length > 0);
    const check = p.state.checks[sha('two')];
    assert.equal(check.conclusion, 'pending');
    assert.equal(check.summary, 'not proven now: nobody can say whether the last run wrote the record');
  });
});
