// A platform that deleted what the record names: a person may state it, and it stays marked as stated.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';

import { reconcile } from '../lib/reconcile.mjs';
import { status } from '../lib/status.mjs';
import { why } from '../lib/why.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { renderReconcile, renderWhy } from '../lib/render.mjs';
import { bytesOf, hashOf } from '../lib/advance.mjs';
import { settle } from '../lib/settle.mjs';
import { cleanTemps, tenant as example } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { PASSING, at, person, sha, taskFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const task = { task: 'ORD-142' };
const open = (f) => { f.changes[0].merged = null; };
/** A task recorded up to `mergeable`; then the platform deletes the end-to-end run, and the change is merged. */
async function deleted() {
  p = await platform({ tasks: { 'ORD-142': taskFacts(open) } });
  const root = p.clone();
  assert.equal((await reconcile(p.ctx(root), task)).subjects[0].state, 'mergeable');
  const { ref } = taskFacts().tests[2];
  p.state.tasks['ORD-142'] = taskFacts((f) => { f.tests.splice(2, 1); });
  const r = await reconcile(p.ctx(root), task);
  assert.deepEqual([r.exitCode, r.subjects[0].added], [2, []]);
  return { root, ref, r, asked: r.subjects[0].canState };
}
const state = ({ refs, upTo }, edit = () => {}) => p.changeTenant((t) => {
  const s = { subject: { kind: 'task', id: 'ORD-142' }, refs, upTo, by: person('1002'), at: at(200), reason: 'The runs are deleted after ninety days' };
  edit(s);
  t.statements = [s];
});

test('the refusal says which fact is gone and what a person has to write to state it', async () => {
  const { r, ref, asked } = await deleted();
  assert.deepEqual(asked.refs, [ref]);
  assert.match(asked.upTo, /^sha256:[a-f0-9]{64}$/);
  assert.match(renderReconcile(r), new RegExp(`${asked.upTo}`));
});

test('stated by a person: the task goes on, and the record and every report say that it was stated', async () => {
  const { root, ref, asked } = await deleted();
  state(asked);
  const r = await reconcile(p.ctx(root), task);
  assert.equal(r.exitCode, 0, JSON.stringify(r.subjects));
  assert.deepEqual([r.subjects[0].state, r.subjects[0].stated], ['merged', [ref]]);
  const steps = Object.entries(p.record()).filter(([f]) => f.startsWith('tasks/')).map(([, text]) => JSON.parse(text));
  const marks = steps.flatMap((s) => s.evidence.filter((e) => e.kind === 'statement'));
  assert.deepEqual(marks, [{ kind: 'statement', ref: `statement/${ref}`, status: 'stated', account: person('1002') }]);
  assert.equal(verifyLedger(p.ctx(root)).verdict, 'intact');
  assert.deepEqual(status(p.ctx(root)).tasks[0].stated, [ref]);
  const explained = why(p.ctx(root), { key: 'ORD-142' });
  assert.deepEqual(explained.subjects[0].facts.filter((f) => f.heldBy === 'stated').map((f) => f.ref), [ref]);
  assert.match(renderWhy(explained), /a person stated it/);
  // Again: nothing new, and not marked twice.
  assert.deepEqual((await reconcile(p.ctx(root), task)).subjects[0].added, []);
});

test('a statement covers only the steps and the facts it names', async () => {
  const cases = {
    'another fact': (s) => { s.refs = ['run/999']; },
    'another task': (s) => { s.subject.id = 'ORD-143'; },
    'a step that is not in the record': (s) => { s.upTo = `sha256:${'0'.repeat(64)}`; },
  };
  for (const [name, edit] of Object.entries(cases)) {
    const { root, asked } = await deleted();
    state(asked, edit);
    const r = await reconcile(p.ctx(root), task);
    assert.deepEqual([r.exitCode, r.subjects[0].added], [2, []], name);
    await p.close();
  }
});

test('a statement does not turn a failure into a pass: what the platform still says wins afterwards', async () => {
  const { root, asked } = await deleted();
  state(asked);
  p.state.tasks['ORD-142'] = taskFacts((f) => {
    open(f);
    f.tests.splice(2, 1);
    f.changes[0].heads.push({ commit: sha('three'), at: at(75) });
  });
  const r = await reconcile(p.ctx(root), task);
  assert.equal(r.subjects[0].state, 'in_verification', JSON.stringify(r.subjects));
});

describe('what a statement may cover', () => {
  const tenant = example();
  const given = (facts, steps, t = tenant) => settle({ kind: 'task', id: 'ORD-142', tenant: t, facts, steps, seams: PASSING });
  const stating = (...asked) => ({ ...tenant, statements: asked.map(({ refs, upTo }) => ({ subject: { kind: 'task', id: 'ORD-142' }, refs, upTo, by: person('1002'), at: at(200), reason: 'deleted by the platform' })) });
  const { steps } = given(taskFacts(open), []);
  const less = taskFacts((f) => { open(f); f.tests.splice(2, 1); });
  const gone = taskFacts().tests[2].ref;
  const last = steps.at(-1);
  const forged = (more) => ({ ...last, seq: last.seq + 1, previous: hashOf(bytesOf(last)), from: 'mergeable', to: 'merged', at: at(90), cause: { kind: 'change', ref: 'change/999' }, evidence: [{ kind: 'change', ref: 'change/999' }], ...more });

  test('it is asked for one step, shown with its move, and only the first in doubt', () => {
    const { canState } = given(less, steps);
    assert.deepEqual([canState.refs, canState.step.from, canState.step.to], [[gone], 'in_verification', 'dev_queued']);
    assert.equal(canState.upTo, hashOf(bytesOf(steps[canState.step.seq - 1])));
    assert.equal(given(less, steps, stating(canState)).outcome, 'ok');
  });

  test('a step forged after the deleted fact is not covered, whether it was there before the statement or came later', () => {
    for (const evidence of [[{ kind: 'change', ref: 'change/999' }], [{ kind: 'change', ref: gone }]]) {
      const all = [...steps, forged({ evidence })];
      const asked = given(less, all).canState;
      assert.equal(asked.step.to, 'dev_queued', 'the forged step is not the one a person is asked about');
      const r = given(less, all, stating(asked));
      assert.deepEqual([r.outcome, r.added], ['could-not-measure', []]);
      // The person is shown the forged move by itself, and has to state that one too.
      assert.deepEqual([r.canState.step.seq, r.canState.step.to], [last.seq + 1, 'merged']);
    }
  });

  test('a forged step that names facts the platform still has is refused, and nothing can be stated', () => {
    const all = [...steps, forged({ cause: { kind: 'change', ref: 'change/318' }, evidence: [{ kind: 'change', ref: 'change/318' }] })];
    const r = given(less, all, stating(given(less, all).canState));
    assert.deepEqual([r.outcome, r.canState], ['refused', null]);
  });
});
