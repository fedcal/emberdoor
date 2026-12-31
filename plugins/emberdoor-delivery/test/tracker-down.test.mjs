// M157 · the tracker does not answer: the release goes on, no task moves, and the record says what is missing (REQ-DELIV-023).
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { promote } from '../lib/promote.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderStatus } from '../lib/render.mjs';
import { status } from '../lib/status.mjs';
import { fileOfRead, readNote, summaryOf } from '../lib/tracker-reads.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at } from './fixtures/history.mjs';
import { changedPart } from './fixtures/platform.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);

/** The four ways in which a tracker does not answer, each as the client gives it to the adapter. */
const REFUSALS = {
  'a time-out': { status: 'could-not-measure', reason: 'no answer in time' },
  'an error of its own': { status: 'could-not-measure', reason: 'it answered 503' },
  'a limit that was reached': { status: 'could-not-measure', reason: 'it answered 429' },
  'a credential it does not take': { status: 'could-not-measure', reason: 'it answered 401' },
};
let calls;
/** The context at one minute of the story, with a tracker that answers `refusal` to every call, or with a good one. */
const moment = (minutes, refusal = null) => {
  const base = c.ctx({ now: () => Date.parse(at(minutes)) });
  if (!refusal) return base;
  const refuse = async () => { calls += 1; return refusal; };
  return { ...base, http: { ...base.http, adapters: { facts: changedPart(base.http.adapters.facts, 'tracker', 'jira', () => ({ readItems: refuse, readItem: refuse })) } } };
};
const shown = (minutes) => status(moment(minutes), { fetch: true });
const stateOf = (r, kind) => r[kind][0]?.state ?? null;

describe('with a tracker that refuses every call (-023)', () => {
  for (const [name, refusal] of Object.entries(REFUSALS)) {
    test(`${name}: the release goes from the cut to production, the task stays where it was, and the record says it`, async () => {
      c = await cycle();
      calls = 0;
      c.upTo(56);
      assert.equal((await reconcile(moment(56), { task: 'ORD-142' })).exitCode, 0);
      const before = stateOf(shown(56), 'tasks');
      const states = [];
      for (const minutes of [95, 110, 125, 145, 600]) {
        c.upTo(minutes);
        const r = await reconcile(moment(minutes, refusal), { release: 'r-7' });
        assert.equal(r.exitCode, 0, JSON.stringify(r.subjects));
        states.push(r.subjects.find((s) => s.kind === 'release').state);
      }
      assert.deepEqual(states, ['cut', 'in_acceptance', 'awaiting_approval', 'deploying', 'live']);
      assert.ok(calls > 0, 'the tracker was asked');
      const t = await reconcile(moment(601, refusal), { task: 'ORD-142' });
      assert.deepEqual([t.exitCode, t.subjects[0].added], [2, []]);
      const s = shown(602);
      assert.equal(stateOf(s, 'tasks'), before, 'and no task changed state for that reason');
      assert.deepEqual(s.tracker, { status: 'could-not-measure', since: at(95), lastGood: at(56), stale: false });
      assert.match(renderStatus(s), /Tracker: could-not-measure since \S+, last good read \S+/);
      assert.equal(verifyLedger(moment(602), {}).exitCode, 0, 'the note is a file that the record knows');
      assert.doesNotMatch(JSON.stringify(c.p.record()), /it answered|in time/, 'without the words of the platform');
    });
  }

  test('a promotion to production is judged without it, and so is the way back', async () => {
    c = await cycle();
    c.upTo(125);
    const refusal = REFUSALS['a time-out'];
    const before = await promote(moment(125, refusal), { check: 'production', release: 'r-7', 'before-approval': true });
    assert.equal(before.exitCode, 0, before.reason);
    assert.ok(before.rollback.possible && before.rollback.rehearsal, 'the rehearsal of the way back is read');
    assert.ok(before.promotion.checks.every((x) => x.status === 'pass'), JSON.stringify(before.promotion.checks));
    c.upTo(145);
    assert.equal((await promote(moment(145, refusal), { check: 'production', release: 'r-7' })).exitCode, 0);
  });

  test('when it answers again the next run reads what was missing, and the note says so', async () => {
    c = await cycle();
    c.upTo(200);
    await reconcile(moment(200, REFUSALS['a time-out']), { task: 'ORD-142' });
    assert.equal(stateOf(shown(200), 'tasks'), null);
    assert.equal((await reconcile(moment(260), { task: 'ORD-142' })).exitCode, 0);
    const s = shown(261);
    assert.ok(stateOf(s, 'tasks'));
    assert.deepEqual(s.tracker, { status: 'ok', since: at(260), lastGood: at(260), stale: false });
  });
});

describe('the last good read (-023)', () => {
  const DAY = 24 * 60;
  test('older than one day: status says so and ends with 2, and still shows what it has', async () => {
    c = await cycle();
    c.upTo(200);
    await reconcile(moment(200), { task: 'ORD-142' });
    assert.equal(shown(200 + DAY).exitCode, 0, 'one day is not more than one day');
    const late = shown(201 + DAY);
    assert.deepEqual([late.exitCode, late.verdict, late.tracker.stale], [2, 'could-not-measure', true]);
    assert.match(late.reason, /the tracker was last read .*more than a day ago/);
    assert.equal(late.tasks.length, 1);
    assert.match(renderStatus(late), /ORD-142/);
    await reconcile(moment(202 + DAY), { task: 'ORD-142' });
    assert.equal(shown(203 + DAY).exitCode, 0);
  });

  test('never: the same, and a record with a problem stays a finding', async () => {
    c = await cycle();
    c.upTo(200);
    await reconcile(moment(200, REFUSALS['a time-out']), { release: 'r-7' });
    const never = shown(201);
    assert.deepEqual([never.exitCode, never.tracker.lastGood], [2, null]);
    assert.match(never.reason, /never/);
    c.addToRecord('reads/tracker/one.json', '{}');
    assert.equal(shown(202).exitCode, 1);
  });

  test('a project with no tracker has none to wait for', async () => {
    c = await cycle({ tenant: tenant((t) => { delete t.tracker; }) });
    c.upTo(200);
    await reconcile(moment(200), { release: 'r-7' });
    const s = shown(200 + 3 * DAY);
    assert.deepEqual([s.exitCode, s.tracker], [0, null]);
    assert.ok(!Object.keys(c.p.record()).some((f) => f.startsWith('reads/')));
  });

  test('a note is added when something changed or half a day went by, and not at every run', () => {
    const T = { tenant: 'orders' };
    const one = readNote(T, [], 'ok', at(0));
    assert.deepEqual(one, { format: 1, tenant: 'orders', part: 'tracker', status: 'ok', at: at(0) });
    assert.equal(readNote(T, [one], 'ok', at(719)), null);
    assert.ok(readNote(T, [one], 'ok', at(720)));
    const down = readNote(T, [one], 'could-not-measure', at(5));
    assert.equal(readNote(T, [one, down], 'could-not-measure', at(5000)), null, 'it is still down');
    assert.equal(readNote(T, [one], null, at(5000)), null, 'nobody asked');
    assert.deepEqual(summaryOf([down, one], Date.parse(at(6))), { status: 'could-not-measure', since: at(5), lastGood: at(0), stale: false });
    assert.equal(summaryOf([one], Date.parse(at(0)) - 1000), null, 'a note from later than now does not count');
  });

  test('a note that a hand changed is damage', async () => {
    c = await cycle();
    c.upTo(200);
    await reconcile(moment(200), { task: 'ORD-142' });
    const { path, bytes } = fileOfRead({ format: 1, tenant: 'orders', part: 'tracker', status: 'ok', at: at(9000) });
    c.addToRecord(path, String(bytes).replace('ok', 'could-not-measure'));
    assert.equal(verifyLedger(moment(201), { fetch: true }).exitCode, 1);
  });
});
