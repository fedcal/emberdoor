// A platform that deleted what the record names: a person may state it, and it stays marked as stated.
import { test, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';

import { reconcile } from '../lib/reconcile.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { renderReconcile } from '../lib/render.mjs';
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

test('a step forged after the statement is not covered by it', () => {
  const tenant = example();
  const given = (facts, steps, t = tenant) => settle({ kind: 'task', id: 'ORD-142', tenant: t, facts, steps, seams: PASSING });
  const { steps } = given(taskFacts(open), []);
  const last = steps.at(-1);
  const less = taskFacts((f) => { open(f); f.tests.splice(2, 1); });
  const asked = given(less, steps).canState;
  const stated = { ...tenant, statements: [{ subject: { kind: 'task', id: 'ORD-142' }, ...asked, by: person('1002'), at: at(200), reason: 'deleted' }] };
  assert.equal(given(less, steps, stated).outcome, 'ok');
  const forged = { ...last, seq: last.seq + 1, previous: hashOf(bytesOf(last)), from: 'mergeable', to: 'merged', at: at(90), cause: { kind: 'change', ref: 'change/999' }, evidence: [{ kind: 'change', ref: asked.refs[0] }] };
  const r = given(less, [...steps, forged], stated);
  assert.deepEqual([r.outcome, r.added], ['could-not-measure', []]);
});
