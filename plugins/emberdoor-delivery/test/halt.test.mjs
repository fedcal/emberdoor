/** A halt ends only by a person who looked: not because the platform forgot the run, and not on a version nobody knows (REQ-DELIV-046). */
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, describe, test } from 'node:test';

import { haltOf } from '../lib/environment-runs.mjs';
import { nextRelease } from '../lib/release-rules.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, digestsOf, person } from './fixtures/history.mjs';
import { cleanTemps } from './fixtures/project.mjs';

after(cleanTemps);
const [OLD, NEW] = [digestsOf('r5'), digestsOf('r6')];
const MIXED = [OLD[0], NEW[1]];
const run = (n, more = {}) => ({ job: 'deployment', ended: 'bad', onMain: true, commit: 'a'.repeat(40), by: null, before: OLD, asked: NEW, after: MIXED, at: at(n), ref: `run/${2000 + n}`, ...more });
const resume = (n, seen) => run(n, { job: 'resume', ended: 'good', by: person('1002'), before: null, asked: null, after: seen });

let c;
beforeEach(async () => { c = await cycle(); });
afterEach(() => c.close());
const production = (...runs) => { c.p.state.environments.production = { id: 'production', runs }; };
const halted = async () => {
  const r = await c.promote();
  const check = r.promotion.checks.find((x) => x.id === 'not-halted');
  return [r.exitCode, check.status, check.ref];
};

test('a halt stays when the platform forgets the failed run, and is then not measured', async () => {
  c.upTo(145);
  production(run(100));
  await c.reconcile({ release: 'r-7' });
  assert.equal(Object.keys(c.p.record()).filter((f) => f.startsWith('environments/production/')).length, 1);
  assert.deepEqual(await halted(), [1, 'fail', 'run/2100']);
  production();
  assert.deepEqual(await halted(), [2, 'could-not-measure', 'run/2100']);
});

test('only a resume that the platform gives ends it: one that only the record holds does not', async () => {
  c.upTo(145);
  production(run(100), resume(101, OLD));
  await c.reconcile({ release: 'r-7' });
  assert.equal((await halted())[1], 'pass');
  production();
  assert.equal((await halted())[1], 'could-not-measure', 'the copy of the resume opens nothing');
  production(resume(140, OLD));
  assert.equal((await halted())[1], 'pass', 'a new one does');
});

test('a resume ends a halt only on the version of before or on the new one, whole', () => {
  for (const [seen, ends] of [[OLD, true], [NEW, true], [MIXED, false], [digestsOf('r9'), false]]) assert.equal(haltOf([run(10), resume(20, seen)]) === null, ends);
  assert.equal(haltOf([run(10, { before: null }), resume(20, OLD)]) === null, false, 'nobody knew what ran before');
});

test('the release follows the same rule: back to the old version, or tested again on its own', () => {
  const env = { id: 'production', role: 'production', approval: 'platform', commands: {}, approvers: [] };
  const step = (seen) => nextRelease('rollback_failed', {
    previous: OLD, digests: NEW, tests: [], deployments: [], displaced: [], successors: [],
    observations: [{ environment: 'production', digests: seen, at: at(21), ref: 'run/2021' }],
    decisions: [{ kind: 'resumed', environment: 'production', by: person('1002'), enforcement: 'enforced', at: at(20), ref: 'run/2020' }],
  }, { production: env, acceptance: [], enteredAt: at(10), cutAt: at(1) })?.to ?? null;
  assert.deepEqual([step(OLD), step(NEW), step(MIXED)], ['rolled_back', 'verifying', null]);
});

test('a platform that does not answer is not a forged record', async () => {
  c.upTo(145);
  assert.equal((await c.reconcile({ release: 'r-7' })).exitCode, 0);
  c.p.state.tasks['ORD-142'] = { raw: { status: 500, json: {} } };
  const p = await c.promote();
  assert.deepEqual([p.exitCode, /do not say|nothing confirms/.test(p.reason)], [2, false], p.reason);
  const r = await c.reconcile({ release: 'r-7' });
  assert.deepEqual([r.exitCode, r.subjects[0].outcome], [2, 'could-not-measure'], r.subjects[0].reason);
});

test('a failed run that is later than the clock of this computer halts all the same, and the difference is said', async () => {
  c.upTo(145);
  const now = Date.parse(at(600));
  const reasonAt = async (n, more) => { production(run(n, more)); const r = await c.promote(); return [r.exitCode, r.promotion.checks.find((x) => x.id === 'not-halted')]; };
  assert.equal(new Date(now).toISOString().slice(0, 16), at(600).slice(0, 16));
  const [exit, check] = await reasonAt(602);
  assert.deepEqual([exit, check.status], [1, 'fail']);
  assert.match(check.reason, /halted.*2 minute\(s\) later than the clock of this computer/);
});

test('a resume that is later than the clock of this computer ends nothing yet', async () => {
  c.upTo(145);
  production(run(100), resume(602, OLD));
  assert.deepEqual((await halted()).slice(0, 2), [1, 'fail']);
  production(run(100), resume(599, OLD));
  assert.equal((await halted())[1], 'pass');
});

describe('R10: a failed run that is started again keeps its number on some platforms, and the halt with it', () => {
  const again = { 'it deployed nothing': { asked: null, before: NEW, after: null }, 'it went well': { ended: 'good', after: NEW }, 'it came back to the old version': { after: OLD } };
  for (const [name, more] of Object.entries(again)) {
    test(`${name}: still halted, and not measured until a person starts resume`, async () => {
      c.upTo(145);
      production(run(100));
      await c.reconcile({ release: 'r-7' });
      const second = { ...run(105, more), ref: run(100).ref };
      production(second);
      assert.deepEqual(await halted(), [2, 'could-not-measure', 'run/2100']);
      production(second, resume(110, OLD));
      assert.equal((await halted())[1], 'pass');
    });
  }
  test('a platform that gives every attempt as a run of its own shows both, and the first one halts', async () => {
    c.upTo(145);
    production({ ...run(100), ref: 'run/2100/attempts/1' }, { ...run(105, { ended: 'good', after: NEW }), ref: 'run/2100/attempts/2' });
    assert.deepEqual(await halted(), [1, 'fail', 'run/2100/attempts/1']);
  });
});
