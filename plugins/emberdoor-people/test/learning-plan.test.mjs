/** A learning plan is bound to a gap (M120, REQ-CONS-STRAT-032). */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { description, project } from './helpers.mjs';

const schemaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'emberdoor-core', 'schemas');
const NEED = { ...description('skill-needs').example[0], id: 'postgres' };
const HOLDERS = description('skill-holders').example;
const HELD = { ...description('skills-held').example[0], need: 'postgres' };
const wave = (id, gate) => ({ id, tasks: [{ id: `${id}-1`, description: 'Make the slow query fast', agent: 'ae' }], gate });
const PLAN = {
  schema: 'plan.v1', producedBy: 'capability-planner', goal: 'Close the gap postgres', outOfScope: ['Replication'], rollback: 'Move the milestone',
  waves: [wave('w1', { exercise: 'db/slow.sql', check: 'node --test db' }), wave('w2', { exercise: 'db', check: 'node --test db', updates: 'skills-held:postgres' })],
};
const rules = (r) => r.findings.map((f) => f.rule).sort();
const run = ({ held = [], plan = PLAN, need = 'postgres', needs = [NEED] } = {}) => project({
  rows: { ...(needs ? { 'skill-needs': needs } : {}), 'skill-holders': HOLDERS, ...(held.length ? { 'skills-held': held } : {}) },
  files: { 'db/slow.sql': 'select 1;', 'plan.json': typeof plan === 'string' ? plan : JSON.stringify(plan) },
}).script('learning-plan-check.mjs', '--need', need, ...(plan ? ['--plan', 'plan.json'] : []));

test('a gap and a plan whose waves have an exercise here and a check: 0, and the plan is a valid plan.v1', () => {
  assert.deepEqual(validate(loadSchema('plan.v1', schemaDir).schema, PLAN, { schemaDir }), []);
  assert.equal(run().code, 0);
  assert.equal(run({ plan: null }).code, 0);
  assert.equal(run({ held: [{ ...HELD, evidence: undefined }], plan: null }).code, 0, 'a statement with nothing to show closes no gap');
});

test('no gap: 1, before any plan is written', () => {
  assert.deepEqual(rules(run({ held: [HELD], plan: null })), ['no-gap']);
});

test('a wave without exercise or check, an exercise elsewhere, a register left as it was: 1', () => {
  const change = (gate) => run({ plan: { ...PLAN, waves: [wave('w1', gate), PLAN.waves[1]] } });
  assert.deepEqual(rules(change({ check: 'x' })), ['no-exercise']);
  assert.deepEqual(rules(change({ exercise: 'db' })), ['no-check']);
  for (const exercise of ['https://example.com/course', '../other', 'none.sql']) assert.deepEqual(rules(change({ exercise, check: 'x' })), ['exercise-elsewhere']);
  assert.deepEqual(rules(run({ plan: { ...PLAN, waves: [PLAN.waves[0]] } })), ['register-not-updated']);
});

test('no needs, an unknown need or an unreadable plan: 2', () => {
  assert.equal(run({ needs: null }).code, 2);
  assert.equal(run({ need: 'kafka' }).code, 2);
  assert.equal(run({ plan: 'not json' }).code, 2);
  assert.equal(run({ plan: { schema: 'plan.v1' } }).code, 2);
});
