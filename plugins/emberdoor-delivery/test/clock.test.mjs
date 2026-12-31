/** A fact that the platform dates later than the clock here is never left out: a bad one refuses, a good one is no proof. */
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { aheadOf, clockProblem } from '../lib/clock.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, person } from './fixtures/history.mjs';
import { cleanTemps } from './fixtures/project.mjs';

after(cleanTemps);
let c;
beforeEach(async () => { c = await cycle(); });
afterEach(() => c.close());
const NOW = 600;
const reconcile = (options) => c.reconcile(options);
const last = (list) => structuredClone(list.at(-1));

test('what is bad, at any depth, and that the same second is not later', () => {
  const facts = { tests: [{ at: at(9), ref: 'run/1', status: 'fail' }], deep: { decisions: [{ at: at(8), ref: 'approval/1', kind: 'approved' }] } };
  assert.deepEqual(aheadOf(facts, at(8)), [{ ref: 'run/1', at: at(9), bad: true }]);
  assert.deepEqual([clockProblem(facts, at(7)).status, clockProblem({ deep: facts.deep }, at(7)).status, clockProblem(facts, at(9))], ['fail', 'could-not-measure', null]);
});

/** Each change adds one fact two minutes after the clock of `promote`. */
const CASES = {
  'a red test of the release': ['release', 'tests', (x) => ({ ...x, status: 'fail', ref: 'run/9001' }), 1],
  'a skipped test of the release': ['release', 'tests', (x) => ({ ...x, status: 'could-not-measure', ref: 'run/9002' }), 2],
  'a green test of the release': ['release', 'tests', (x) => ({ ...x, ref: 'run/9003' }), 2],
  'a rejection of the release': ['release', 'decisions', (x) => ({ ...x, kind: 'rejected', by: person('1002'), ref: 'approval/9004' }), 1],
  'a red test of an item that the release carries': ['task', 'tests', (x) => ({ ...x, status: 'fail', ref: 'run/9005' }), 1],
};
for (const [name, [kind, list, edit, code]] of Object.entries(CASES)) {
  test(`${name}: promote gives exit ${code}, says the clock, and reconcile records nothing of it`, async () => {
    c.upTo(145);
    await reconcile({ release: 'r-7' });
    assert.equal((await c.promote()).exitCode, 0, 'before');
    const facts = kind === 'release' ? c.p.state.releases['r-7'] : c.p.state.tasks['ORD-142'];
    facts[list] = [...facts[list], { ...edit(last(facts[list])), at: at(NOW + 2) }];
    const r = await c.promote();
    assert.equal(r.exitCode, code, r.reason);
    assert.match(JSON.stringify(r), /2 minute\(s\) later than the clock of this computer/);
    const before = c.p.record();
    const asked = await c.promote({ 'read-only': undefined });
    assert.equal(asked.exitCode, code);
    assert.deepEqual(c.p.record(), before);
  });
}
