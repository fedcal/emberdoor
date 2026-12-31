// M153 · the record: REQ-DELIV-007, -012, -017, -025.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { reconcile } from '../lib/reconcile.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { bytesOf, hashOf } from '../lib/advance.mjs';
import { MARKER_TOKEN, cleanTemps, tempDir } from './fixtures/project.mjs';
import { MARKERS, git, platform } from './fixtures/platform.mjs';
import { at, releaseFacts, taskFacts } from './fixtures/history.mjs';

const CHILD = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'reconcile-child.mjs');
const all = { task: 'ORD-142', release: 'r-7' };
let p;
const open = async (given = { tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } }) => { p = await platform(given); };
const recorded = async () => {
  await open();
  const root = p.clone();
  const r = await reconcile(p.ctx(root), all);
  assert.equal(r.exitCode, 0, JSON.stringify(r));
  return root;
};
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const childArgs = (root, more = {}) => [CHILD, JSON.stringify({ root, url: p.server.url, options: { task: 'ORD-142' }, ...more })];
const child = (root) => new Promise((resolve) => {
  const c = spawn(process.execPath, childArgs(root), { env: p.ctx(root).env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  c.stdout.on('data', (d) => { out += d; });
  c.stderr.on('data', (d) => { out += d; });
  c.on('close', (status) => resolve({ status, out }));
});
/** Commit `edit` on the record, as somebody with write permission would, and push it. */
function tamper(edit, { force = false } = {}) {
  const dir = path.join(tempDir(), 'evil');
  git(path.dirname(dir), ['clone', '-q', '-b', 'emberdoor/delivery', p.remote, dir]);
  edit(dir);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '--allow-empty', ...(force ? ['--amend'] : []), '-m', 'x']);
  git(dir, ['push', '-q', ...(force ? ['--force'] : []), 'origin', 'emberdoor/delivery']);
}
const fileFor = (dir, n) => path.join(dir, 'tasks', 'ORD-142', `${n}.json`);
const readStep = (dir, n) => JSON.parse(fs.readFileSync(fileFor(dir, n), 'utf8'));
const writeStep = (dir, n, step) => fs.writeFileSync(fileFor(dir, n), bytesOf(step));

describe('two runs at once (-017)', () => {
  test('two processes append to one task: no step is lost or doubled', async () => {
    await open();
    const roots = [p.clone(), p.clone()];
    const runs = await Promise.all(roots.map(child));
    assert.deepEqual(runs.map((r) => r.status), [0, 0], JSON.stringify(runs));
    const steps = Object.values(p.record()).map((s) => JSON.parse(s)).filter((s) => s.seq).sort((a, b) => a.seq - b.seq);
    assert.deepEqual(steps.map((s) => s.seq), Array.from({ length: 10 }, (_, i) => i + 1));
    assert.equal(verifyLedger(p.ctx(roots[0]), { fetch: true }).exitCode, 0);
  });

  test('a run that lost the race computes again on top of the other one', async () => {
    await open();
    const [root, other] = [p.clone(), p.clone()];
    let once = true;
    const racing = (cmd, args, opts) => {
      if (args.includes('push') && once) {
        once = false;
        const r = spawnSync(process.execPath, childArgs(other, { offline: p.state.tasks }), { env: p.ctx(other).env, encoding: 'utf8' });
        assert.equal(r.status, 0, r.stderr + r.stdout);
      }
      return spawnSync(cmd, args, opts);
    };
    const r = await reconcile(p.ctx(root, { spawn: racing }), { release: 'r-7' });
    assert.equal(r.exitCode, 0, JSON.stringify(r));
    assert.equal(r.calls.at(-1).attempts, 2);
    const files = Object.keys(p.record());
    const count = (dir) => files.filter((f) => f.startsWith(dir)).length;
    assert.deepEqual([count('tasks/ORD-142/'), count('tasks/ORD-142/results/')], [15, 5]);
    assert.deepEqual([count('releases/r-7/'), count('releases/r-7/results/')], [11, 4]);
    assert.equal(git(p.remote, ['rev-list', '--merges', '--count', 'emberdoor/delivery']), '0');
  });

  test('a remote that refuses the push for a rule is could-not-measure, with no second try', async () => {
    await open();
    const hook = path.join(p.remote, 'hooks', 'pre-receive');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    const r = await reconcile(p.ctx(p.clone()), all);
    assert.equal(r.exitCode, 2);
    assert.match(r.reason, /refused the push/);
    assert.equal(r.calls.at(-1).attempts, 1);
    assert.deepEqual(r.subjects.flatMap((s) => s.added), []);
    assert.equal(p.server.calls.some((c) => c.method === 'POST'), false, 'the check says more than the record');
  });
});

describe('a record that was changed (-017)', () => {
  test('an untouched one passes, and says what that proves and what it does not', async () => {
    const root = await recorded();
    const v = verifyLedger(p.ctx(root), { fetch: true });
    assert.equal(v.exitCode, 0, JSON.stringify(v));
    assert.equal(v.steps, 19);
    assert.match(v.proves.join(' '), /changed or removed/);
    assert.match(v.doesNotProve.join(' '), /added by whoever may write/);
  });

  const finds = (name, edit, message, force = false) => test(name, async () => {
    const root = await recorded();
    tamper(edit, { force });
    const v = verifyLedger(p.ctx(root), { fetch: true });
    assert.equal(v.exitCode, 1);
    assert.match(v.problems.map((x) => `${x.path}: ${x.message}`).join('\n'), message);
  });
  finds('an entry in the middle was edited', (d) => writeStep(d, 4, { ...readStep(d, 4), at: at(41) }), /tasks\/ORD-142\/5\.json: its hash/);
  finds('the last entry was edited, which no hash covers', (d) => writeStep(d, 12, { ...readStep(d, 12), at: at(999) }), /12\.json: changed or removed after it was written/);
  finds('the last entry was removed', (d) => fs.rmSync(fileFor(d, 12)), /12\.json: changed or removed/);
  finds('a step that belongs to another tenant (-007)', (d) => writeStep(d, 13, { ...readStep(d, 12), seq: 13, tenant: 'payments' }), /13\.json: it belongs to another tenant/);
  finds('a file that is no step', (d) => fs.writeFileSync(path.join(d, 'notes.txt'), 'hello'), /notes\.txt: not a place of the record/);
  finds('the branch was rewritten with everything consistent', (d) => writeStep(d, 12, { ...readStep(d, 12), at: at(999) }), /rewritten or removed/, true);

  test('nothing is added to a record that has a problem', async () => {
    const root = await recorded();
    tamper((d) => writeStep(d, 4, { ...readStep(d, 4), at: at(41) }));
    const before = p.record();
    const r = await reconcile(p.ctx(root), all);
    assert.equal(r.exitCode, 1);
    assert.match(r.reason, /verify-ledger/);
    assert.deepEqual(p.record(), before);
  });

  test('a branch that was removed is found, and is not started again', async () => {
    const root = await recorded();
    git(p.remote, ['update-ref', '-d', 'refs/heads/emberdoor/delivery']);
    assert.equal(verifyLedger(p.ctx(root), { fetch: true }).exitCode, 1);
    assert.equal((await reconcile(p.ctx(root), all)).exitCode, 1);
    assert.deepEqual(p.record(), {});
  });

  test('a clone that holds only a part of the history cannot say', async () => {
    await recorded();
    tamper(() => {});
    const dir = path.join(tempDir(), 'shallow');
    git(path.dirname(dir), ['clone', '-q', '--depth', '1', '--no-single-branch', pathToFileURL(p.remote).href, dir]);
    const v = verifyLedger(p.ctx(dir), { fetch: true });
    assert.equal(v.exitCode, 2, JSON.stringify(v));
    assert.match(v.reason, /part of the history/);
  });
});

describe('a well-formed step is not evidence', () => {
  /** Add a forged step after the last one, with a right hash and an allowed move. */
  const forge = (to, cause) => tamper((d) => {
    const n = fs.readdirSync(path.join(d, 'tasks', 'ORD-142')).filter((f) => /^\d+\.json$/.test(f)).length;
    const last = readStep(d, n);
    writeStep(d, n + 1, { ...last, seq: n + 1, previous: hashOf(bytesOf(last)), from: last.to, to, cause, evidence: [cause] });
  });
  const beforeFunctionalTests = () => taskFacts((f) => { f.tests.pop(); f.changes[0].merged = null; });

  test('verify-ledger lets it pass, and reconcile does not go on from it', async () => {
    await open({ tasks: { 'ORD-142': beforeFunctionalTests() } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), { task: 'ORD-142' })).subjects[0].state, 'in_functional_test');
    forge('mergeable', { kind: 'test', ref: 'run/1055' });
    assert.equal(verifyLedger(p.ctx(root), { fetch: true }).exitCode, 0);
    const before = p.record();
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.equal(r.exitCode, 1);
    assert.match(r.subjects[0].reason, /the record says mergeable, and the platforms give in_functional_test/);
    assert.deepEqual(r.subjects[0].unconfirmed, [9]);
    assert.deepEqual(p.record(), before);
  });

  test('naming a run that does not exist is could-not-measure', async () => {
    await open({ tasks: { 'ORD-142': beforeFunctionalTests() } });
    const root = p.clone();
    await reconcile(p.ctx(root), { task: 'ORD-142' });
    forge('mergeable', { kind: 'test', ref: 'run/999999' });
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.equal(r.exitCode, 2);
    assert.match(r.subjects[0].reason, /run\/999999, which the platform does not give/);
  });

  test('a forged release does not move its tasks', async () => {
    await open({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts((f) => { f.decisions = []; }) } });
    const root = p.clone();
    await reconcile(p.ctx(root), all);
    tamper((d) => {
      const dir = path.join(d, 'releases', 'r-7');
      const last = JSON.parse(fs.readFileSync(path.join(dir, '2.json'), 'utf8'));
      const cause = { kind: 'decision', ref: 'approval/1' };
      fs.writeFileSync(path.join(dir, '3.json'), bytesOf({ ...last, seq: 3, previous: hashOf(bytesOf(last)), from: 'in_acceptance', to: 'accepted', cause }));
    });
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.equal(r.exitCode, 2, JSON.stringify(r));
    assert.match(r.subjects.find((s) => s.kind === 'task').reason, /^release r-7: /);
  });
});

describe('what is not recorded', () => {
  const refuses = (name, facts, id, exitCode, reason) => test(name, async () => {
    await open({ tasks: { [id]: facts } });
    const r = await reconcile(p.ctx(p.clone()), { task: id });
    assert.equal(r.exitCode, exitCode, JSON.stringify(r));
    assert.match(r.reason ?? r.subjects[0].reason, reason);
    assert.deepEqual(p.record(), {});
    assert.equal(p.server.calls.some((c) => c.method === 'POST'), false);
  });
  refuses('a task of another tenant (-007)', taskFacts((f) => { f.id = 'PAY-9'; f.project = 'PAY'; }), 'PAY-9', 1, /another project/);
  refuses('an answer without a field (-012)', taskFacts((f) => { delete f.items; }), 'ORD-142', 2, /has not the expected shape at task\.items/);
  refuses('an answer that is not JSON (-012)', { raw: { text: '<html>' } }, 'ORD-142', 2, /not JSON/);
  refuses('an answer about another task (-012)', taskFacts((f) => { f.id = 'ORD-1'; }), 'ORD-142', 2, /about another task/);
  refuses('a platform that is down (-012)', { raw: { status: 503 } }, 'ORD-142', 2, /503/);

  test('a key that is a path or an option is refused before anything is read', async () => {
    await open();
    const root = p.clone();
    for (const id of ['../../x', '--upload-pack=x', 'CON', 'a b']) assert.equal((await reconcile(p.ctx(root), { task: id })).exitCode, 1, id);
    assert.deepEqual(p.server.calls, []);
  });

  test('a key that differs from a recorded one only by capitals is refused: it would be one folder on some systems', async () => {
    await open({ tasks: { 'ORD-142': taskFacts(), 'ord-142': taskFacts((f) => { f.id = 'ord-142'; }) } });
    const root = p.clone();
    await reconcile(p.ctx(root), { task: 'ORD-142' });
    const before = p.record();
    const r = await reconcile(p.ctx(root), { task: 'ord-142' });
    assert.equal(r.exitCode, 1, JSON.stringify(r));
    assert.match(r.subjects[0].reason, /differs from ORD-142 only by capital letters/);
    assert.deepEqual(p.record(), before);
  });

  test('without an adapter nothing is guessed: unsupported, exit 2, nothing written', async () => {
    await open();
    const r = await reconcile(p.ctx(p.clone(), { http: { adapters: { facts: { tracker: {}, forge: {}, ci: {} } } } }), all);
    assert.deepEqual([r.exitCode, r.verdict], [2, 'unsupported']);
    assert.deepEqual(p.record(), {});
  });

  test('with the adapters that are shipped, a tracker that none of them reads is not known: exit 2, nothing written', async () => {
    await open();
    // Without `baseUrl` this would ask the real platform.
    const r = await reconcile(p.ctx(p.clone(), { http: { client: { baseUrl: p.server.url } } }), all);
    assert.equal(r.exitCode, 2, JSON.stringify(r));
    assert.deepEqual(p.record(), {});
  });
});

test('the record holds no address, no name, no text of a platform and no credential (-025)', async () => {
  await recorded();
  assert.ok(p.server.calls.length > 0);
  const commits = git(p.remote, ['log', '--format=%an %ae %cn %ce %B', 'emberdoor/delivery']);
  const text = [commits, ...Object.entries(p.record()).flat()].join('\n');
  assert.ok(text.includes('ORD-142'));
  for (const m of [...MARKERS, MARKER_TOKEN, '@', 'http', 'example.org']) assert.equal(text.includes(m), false, m);
});
