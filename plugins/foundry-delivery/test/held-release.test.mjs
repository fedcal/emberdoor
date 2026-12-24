// M153 · a result that holds a release where it is, because it proves nothing or because it is red once
// production is being changed, is written down as a step. Seen and then deleted, it is "could not be
// measured": the pass before it does not count again.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';

import { replay } from '../lib/advance.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { status } from '../lib/status.mjs';
import { renderReconcile, renderStatus } from '../lib/render.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { PASSING, at, digestsOf, releaseFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const T = tenant((t) => { t.environments[1].approval = 'platform'; });
const release = { release: 'r-7' };
const run = (n, more = {}) => ({ kind: 'functional', status: 'pass', ran: 3, skipped: 0, environment: 'acceptance', digests: digestsOf('r7'), at: at(n), ref: `run/${1000 + n}`, ...more });
const skipped = (n, more = {}) => run(n, { skipped: 1, ...more });
const red = (n, more = {}) => run(n, { status: 'fail', ...more });
const inProduction = { kind: 'verify', environment: 'production' };
const expired = (f) => {
  f.decisions[1] = { ...f.decisions[1], kind: 'expired' };
  f.tests = f.tests.slice(0, 2);
};
/** Approved, and nobody has looked at production since. */
const notSeenYet = (f) => { f.observations.pop(); f.tests = f.tests.slice(0, 2); };
const steps = (edit, seams = PASSING) => replay({ kind: 'release', id: 'r-7', tenant: T, facts: releaseFacts(edit), seams });
const slow = { ...PASSING, promotion: (r) => (r.tests.some((t) => t.at >= at(130)) ? { status: 'pass', ref: 'promotion/r-7', at: at(130) } : { status: 'could-not-measure' }) };
const nothing = () => {};

// Cut at 90, in acceptance since 105, accepted at 120, approved at 140, seen in production at 151, live at 185.
const HELD = [
  ['cut', skipped(104, { kind: 'verify' }), 'could-not-measure'],
  ['in_acceptance', skipped(112), 'could-not-measure'],
  ['in_acceptance', run(112, { ran: 0 }), 'could-not-measure'],
  ['accepted', skipped(125), 'could-not-measure', nothing, slow],
  ['awaiting_approval', run(125, { status: 'could-not-measure' }), 'could-not-measure'],
  ['approval_expired', skipped(145), 'could-not-measure', expired],
  ['deploying', skipped(145), 'could-not-measure', notSeenYet],
  ['deploying', red(145), 'fail', notSeenYet],
  ['verifying', skipped(160), 'could-not-measure'],
  ['verifying', red(160), 'fail'],
  ['verifying', skipped(185, { ...inProduction, ref: 'run/9999' }), 'could-not-measure'],
];
const titled = (state, result) => `${state}, ${result.kind} of ${result.environment} ${result.status}, ${result.skipped} skipped, ${result.ran} ran`;

describe('it becomes a step that stays in the same state and names the run', () => {
  for (const [state, result, word, edit = nothing, seams = PASSING] of HELD) {
    test(titled(state, result), () => {
      const last = steps((f) => { edit(f); f.tests.push(result); }, seams).at(-1);
      assert.deepEqual([last.from, last.to, last.at, last.cause], [state, state, result.at, { kind: 'test', ref: result.ref }]);
      assert.deepEqual(last.evidence.map((e) => [e.ref, e.status]), [[result.ref, word]], 'never recorded as a pass');
    });
  }

  test('once for each result, and only when one had passed before it', () => {
    const held = (edit) => steps(edit).filter((s) => s.from === s.to).map((s) => [s.cause.ref, s.at]);
    assert.deepEqual(held(nothing), []);
    assert.deepEqual(held((f) => { f.tests.push(skipped(95), skipped(102)); }), [], 'nothing had passed yet');
    assert.deepEqual(held((f) => { f.tests.push(skipped(125, { kind: 'lint' }), skipped(126, { digests: digestsOf('other') }), skipped(127, { environment: 'development' })); }), [], 'nobody asks for it');
    assert.deepEqual(held((f) => { f.tests.push(skipped(125), skipped(126, { kind: 'verify' })); }), [['run/1125', at(125)], ['run/1126', at(126)]]);
    // A platform that starts a run again keeps its number: the second attempt is another result.
    const same = { ref: 'run/1125' };
    assert.deepEqual(held((f) => { f.tests.push(skipped(125), run(130, same), skipped(135, same)); }), [['run/1125', at(125)], ['run/1125', at(135)]]);
  });
});

describe('it changes nothing else', () => {
  test('a new pass lets the release go on, and what was said before it is asked again', () => {
    const more = (f) => { f.tests.push(skipped(112), run(115)); };
    assert.deepEqual(steps(more).map((s) => s.to), ['cut', 'in_acceptance', 'in_acceptance', 'accepted', 'awaiting_approval', 'deploying', 'verifying', 'live']);
    const cut = (f) => { f.tests.push(skipped(104, { kind: 'verify' }), run(106, { kind: 'verify' })); };
    assert.deepEqual(steps(cut).map((s) => s.to), ['cut', 'cut', 'in_acceptance', 'accepted', 'awaiting_approval', 'deploying', 'verifying', 'live']);
  });

  test('the observation time of production does not start again', () => {
    const end = steps((f) => { f.tests.push(skipped(160), run(161)); });
    assert.deepEqual([end.at(-1).to, end.at(-1).at], ['live', at(185)]);
  });
});

describe('through the command', () => {
  for (const [state, result, , edit = nothing, seams] of HELD) {
    test(`seen and then deleted: ${titled(state, result)}`, async () => {
      const facts = (more) => releaseFacts((f) => { edit(f); more(f); });
      p = await platform({ releases: { 'r-7': facts((f) => { f.tests.push(result); }) } });
      const root = p.clone();
      const ctx = () => ({ ...p.ctx(root), ...(seams ? { seams } : {}) });
      const seen = await reconcile(ctx(), release);
      assert.deepEqual([seen.exitCode, seen.subjects[0].state], [result.status === 'fail' ? 1 : 2, state]);
      const record = p.record();
      p.state.releases['r-7'] = facts(nothing);
      const r = await reconcile(ctx(), release);
      assert.deepEqual([r.exitCode, r.verdict, r.subjects[0].state, r.subjects[0].added], [2, 'could-not-measure', state, []]);
      assert.ok(r.subjects[0].reason.includes(result.ref), r.subjects[0].reason);
      assert.deepEqual(p.record(), record);
    });
  }

  test('still there and followed by a pass: the record is given again and the release goes on', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(skipped(160)); }) } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), release)).exitCode, 2);
    assert.deepEqual((await reconcile(p.ctx(root), release)).subjects[0].added, [], 'written once');
    p.state.releases['r-7'] = releaseFacts((f) => { f.tests.push(skipped(160), run(170)); });
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.subjects[0].state], [0, 'live']);
  });

  test('status says since when the release is in its state, and what holds it', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(skipped(160)); }) } });
    const root = p.clone();
    await reconcile(p.ctx(root), release);
    const [r] = status(p.ctx(root)).releases;
    assert.deepEqual([r.state, r.since, r.cause.ref], ['verifying', at(151), 'run/1160']);
  });
});

describe('a rejected release is said in the first line, with what rejected it', () => {
  const first = (text) => text.split('\n')[0];

  test('by reconcile and by status, which only read: exit 0', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(red(125)); }) } });
    const root = p.clone();
    for (const added of [4, 0]) {
      const r = await reconcile(p.ctx(root), release);
      assert.deepEqual([r.exitCode, r.subjects[0].cause, r.subjects[0].added.length > 0], [0, { kind: 'test', ref: 'run/1125' }, added > 0]);
      assert.equal(first(renderReconcile(r)), 'REJECTED: release r-7, because of test run/1125');
    }
    const s = status(p.ctx(root), { key: 'r-7' });
    assert.equal(s.exitCode, 0);
    assert.equal(first(renderStatus(s)), 'REJECTED: release r-7, because of test run/1125');
  });

  test('not of any other release', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    assert.doesNotMatch(renderReconcile(await reconcile(p.ctx(root), release)), /REJECTED/);
    assert.doesNotMatch(renderStatus(status(p.ctx(root), { key: 'r-7' })), /REJECTED/);
  });
});
