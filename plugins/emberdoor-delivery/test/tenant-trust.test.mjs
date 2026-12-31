// M155 · a change to the delivery file does not judge the change that brings it: REQ-DELIV-008.
import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TENANT_FILE } from '../lib/tenant.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { generated } from './fixtures/pipeline.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { git } from './fixtures/platform.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);
const skip = (t) => { t.endToEnd = { skip: true, reason: 'not needed' }; };
const untested = { task: (f) => { f.tests = f.tests.filter((t) => t.kind !== 'end-to-end'); } };

/** The branch of the task also rewrites the delivery file: no end-to-end test is asked for any more. */
function weaken(root) {
  git(root, ['checkout', '-q', 'feature/ORD-142']);
  const file = path.join(root, ...TENANT_FILE.split('/'));
  const t = JSON.parse(fs.readFileSync(file, 'utf8'));
  skip(t);
  fs.writeFileSync(file, JSON.stringify(t));
}

test('the branch that says no end-to-end test is needed is still asked for one, by the file of the default branch', async () => {
  c = await cycle(untested);
  c.upTo(56);
  weaken(c.root);
  const r = await c.promote({ check: 'development', task: 'ORD-142', commit: c.commit });
  assert.equal(r.exitCode, 1, r.reason);
  assert.match(r.reason, /no end-to-end test ran/);
});

test('once the change of the file is on the default branch it counts', async () => {
  c = await cycle({ ...untested, tenant: undefined });
  c.upTo(56);
  c.p.changeTenant(skip);
  const r = await c.promote({ check: 'development', task: 'ORD-142', commit: c.commit });
  assert.equal(r.promotion.checks.find((x) => x.id === 'end-to-end')?.status, 'pass', JSON.stringify(r.promotion.checks));
});

test('in the generated pipeline every job that decides, deploys or records takes the files of the default branch', () => {
  const { jobs } = generated().raw;
  const deciding = Object.entries(jobs).filter(([, j]) => /delivery (promote|reconcile|observe)/.test(JSON.stringify(j.steps)));
  assert.ok(deciding.length >= 6);
  for (const [id, j] of deciding) assert.equal(j.steps.find((s) => s.id === 'code').with.ref, '${{ github.event.repository.default_branch }}', id);
});
