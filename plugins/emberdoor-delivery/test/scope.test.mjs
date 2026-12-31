/** One red task stops its own way and nobody else's (REQ-DELIV-013). */
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { cycle } from './fixtures/cycle.mjs';
import { at } from './fixtures/history.mjs';
import { cleanTemps } from './fixtures/project.mjs';

after(cleanTemps);
let c;
beforeEach(async () => {
  c = await cycle();
  c.upTo(145);
  const red = structuredClone(c.p.state.tasks['ORD-142']);
  Object.assign(red, { id: 'ORD-900', candidates: [], deployments: [], observations: [] });
  red.changes[0] = { ...red.changes[0], merged: null };
  red.tests = [{ ...red.tests.find((t) => t.kind === 'unit'), status: 'fail', at: at(60), ref: 'run/9060' }];
  c.p.state.tasks['ORD-900'] = red;
  await c.reconcile({ task: 'ORD-900' });
});
afterEach(() => c.close());

test('the run of a release, of its task and of its branch does not see it', async () => {
  for (const asked of [{ release: 'r-7' }, { task: 'ORD-142' }, { branch: 'feature/ORD-142-totals' }]) {
    const r = await c.reconcile(asked);
    assert.equal(r.exitCode, 0, `${JSON.stringify(asked)}: ${r.reason}`);
  }
  assert.equal((await c.reconcile({ branch: 'feature/ORD-900' })).exitCode, 1, 'its own does');
  assert.equal((await c.reconcile({})).exitCode, 1, 'and so does the run that names nothing');
});

test('a branch that carries no key, or two, is not measured', async () => {
  for (const branch of ['feature/totals', 'ORD-142-and-ORD-900']) assert.equal((await c.reconcile({ branch })).exitCode, 2, branch);
});
