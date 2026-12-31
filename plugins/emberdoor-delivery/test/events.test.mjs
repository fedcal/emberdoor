// M153 · an event twice, late, lost, or a run killed at any write: REQ-DELIV-018, -019, -020.
// An event carries no fact: it only says "look now". So each case is a different order of looks at the
// same platform, and the record must end the same, byte for byte, as with one look per event.
import { test, describe, afterEach, after, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { reconcile } from '../lib/reconcile.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { viewAt } from '../lib/facts.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { changedPart, platform } from './fixtures/platform.mjs';
import { at, releaseFacts, sha, taskFacts } from './fixtures/history.mjs';

const CHILD = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'reconcile-child.mjs');
/** The moments at which the platform sends an event, in minutes. */
const EVENTS = [5, 20, 30, 40, 55, 61, 70, 80, 90, 105, 120, 152, 185];
/** The unit test of the first commit is red at 30, and the one of the next commit makes up for it at 51. */
const isRed = (now) => now >= 30 && now < 51;
const task = taskFacts();
const release = releaseFacts();
let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

/** The steps without the commit the tenant file was read from: it is another commit in each fixture. */
const lasting = (record) => Object.fromEntries(Object.entries(record).map(([file, text]) => {
  const { actor, previous, ...step } = JSON.parse(text);
  return [file, step];
}));

/** Look once for each entry of `looks`: { now, sent }: the platform is at `now` whatever event was sent. */
async function play(looks) {
  p = await platform();
  const root = p.clone();
  for (const now of looks) {
    p.state.tasks = { 'ORD-142': viewAt(task, at(now)) };
    p.state.releases = now >= 90 ? { 'r-7': viewAt(release, at(now)) } : {};
    const r = await reconcile(p.ctx(root), { task: 'ORD-142', ...(now >= 90 ? { release: 'r-7' } : {}) });
    assert.equal(r.exitCode, isRed(now) ? 1 : 0, JSON.stringify(r));
  }
  assert.equal(verifyLedger(p.ctx(root), { fetch: true }).exitCode, 0);
  return { record: lasting(p.record()), checks: structuredClone(p.state.checks), posts: p.server.calls.filter((c) => c.method === 'POST').length };
}

describe('events', () => {
  let plain;
  before(async () => { plain = await play(EVENTS); await p.close(); p = null; });

  test('the plain run ends delivered, with 12 steps and 5 results of the task, and 7 and 4 of the release', () => {
    assert.equal(plain.record['tasks/ORD-142/12.json'].to, 'delivered');
    assert.equal(plain.record['releases/r-7/7.json'].to, 'live');
    const count = (re) => Object.keys(plain.record).filter((f) => re.test(f)).length;
    assert.deepEqual([/^tasks\/ORD-142\/\d/, /^tasks\/ORD-142\/results/, /^releases\/r-7\/\d/, /^releases\/r-7\/results/].map(count), [12, 5, 7, 4]);
    assert.equal(count(/^reads\/tracker\//), 1, 'the tracker answered: said once, and not at every run');
    assert.equal(Object.keys(plain.record).length, 30);
  });

  test('every event twice (-018): the same record, and the check is not written twice', async () => {
    assert.deepEqual(await play(EVENTS.flatMap((m) => [m, m])), plain);
  });

  test('two events in the wrong order (-018)', async () => {
    // The later one is handled first; when the earlier one is handled the platform is already past it.
    const swapped = EVENTS.flatMap((m, i) => (i === 6 ? [EVENTS[7]] : [m]));
    const r = await play(swapped);
    assert.deepEqual([r.record, r.checks], [plain.record, plain.checks]);
  });

  test('an event that never arrives (-019), whichever it is', async () => {
    for (const lost of [1, 4, 8]) {
      const r = await play(EVENTS.filter((_, i) => i !== lost));
      assert.deepEqual([r.record, r.checks], [plain.record, plain.checks], `event ${lost}`);
      await p.close();
    }
  });

  test('nothing but the last look (-019): only the check of a commit that was replaced is not there', async () => {
    const r = await play([185]);
    assert.deepEqual(r.record, plain.record);
    assert.deepEqual(r.checks, { [sha('two')]: plain.checks[sha('two')] });
  });
});

describe('a run killed at each write (-020)', () => {
  test('the next run ends with the record and the check of a run that was not killed', async () => {
    const facts = { tasks: { 'ORD-142': viewAt(task, at(70)) } };
    p = await platform(facts);
    // The server answers from this process, so a child that waits for it cannot be waited for with
    // spawnSync: it gets the facts as an argument, and its check goes nowhere.
    const child = (root, killAt) => spawnSync(process.execPath, [CHILD, JSON.stringify({ root, url: p.server.url, options: { task: 'ORD-142' }, offline: facts.tasks, killAt })], { env: p.ctx(root).env, encoding: 'utf8' });
    const whole = child(p.clone(), null);
    assert.equal(whole.status, 0, whole.stderr);
    const { writes } = JSON.parse(whole.stdout);
    const wanted = lasting(p.record());
    assert.equal(Object.keys(wanted).length, 16, '9 steps, 5 results, the note that the tracker answered, and the format');
    assert.ok(writes >= 6, `${writes} writes`);
    await p.close();

    for (let killAt = 0; killAt < writes; killAt += 1) {
      p = await platform(facts);
      const root = p.clone();
      const killed = child(root, killAt);
      assert.notEqual(killed.status, 0, `write ${killAt} was not reached`);
      const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
      assert.equal(r.exitCode, 0, `${killAt}: ${JSON.stringify(r)}`);
      assert.deepEqual(lasting(p.record()), wanted, `killed at write ${killAt}`);
      assert.equal(Object.values(p.state.checks)[0]?.conclusion, 'success', `check after ${killAt}`);
      assert.equal(verifyLedger(p.ctx(root), { fetch: true }).exitCode, 0);
      await p.close();
    }
  });

  test('killed between the record and the check: the next run writes only the check', async () => {
    p = await platform({ tasks: { 'ORD-142': viewAt(task, at(70)) } });
    const root = p.clone();
    const ctx = p.ctx(root);
    const lost = changedPart(ctx.http.adapters.facts, 'forge', 'github', (a) => ({ ...a, writeCheck: async () => { throw new Error('killed'); } }));
    await assert.rejects(reconcile({ ...ctx, http: { ...ctx.http, adapters: { facts: lost } } }, { task: 'ORD-142' }), /killed/);
    const record = p.record();
    assert.equal(Object.keys(record).length, 16);
    assert.deepEqual(p.state.checks, {});
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, r.subjects[0].check, r.subjects[0].added], [0, 'written', []]);
    assert.deepEqual(p.record(), record);
  });
});
