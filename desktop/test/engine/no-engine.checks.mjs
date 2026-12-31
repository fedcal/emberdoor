/** What the app has in place of the engine when it is switched off. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, runs } from '../../src/core/no-engine.mjs';
import { PIECES } from '../../src/core/engine/events.mjs';
import { ENGINE_PARTS, REASONS } from '../../src/core/engine/port.mjs';
import { holdersOf } from '../../src/core/switches.mjs';
import { createStandIn, ORDER } from './stand-in.mjs';

test('without the engine every part of the port is there, and nothing starts', async () => {
  assert.deepEqual([Object.keys(engine), Object.keys(createStandIn().engine)], [ENGINE_PARTS, ENGINE_PARTS]);
  const start = await engine.start(ORDER);
  assert.deepEqual(start, { state: 'no', reason: 'switched-off' });
  assert.ok(REASONS.includes(start.reason));
  const check = await engine.check('/p');
  assert.deepEqual(check, { program: 'not-known', signedIn: 'not-known', plugins: 'not-known', version: null });
  assert.deepEqual(Object.keys(check), Object.keys(await createStandIn().engine.check('/p')));
  assert.ok(PIECES.includes(check.program));
  assert.deepEqual([await engine.question('q'), await engine.answer('q', { allow: true }), await engine.tell('r', 'x'), await engine.stop('r', 'now')], [null, 'too-late', 'over', 'over']);
  assert.deepEqual([engine.holds(), await engine.release('/p', { runId: 'r', by: 'example', at: '2026-12-25T10:00:00Z' })], [[], 'free']);
  assert.equal(engine.subscribe(() => { throw new Error('nobody calls this'); })(), undefined);
  assert.deepEqual([runs.of(ORDER.taskId), runs.watch(() => {})(), runs.seats(() => {})(), await runs.homeOf('/p'), Object.keys(runs)], [null, undefined, undefined, '/p', ['of', 'watch', 'seats', 'homeOf']]);
  assert.ok(Object.isFrozen(engine) && Object.isFrozen(runs));
});

test('it imports nothing, and no switch takes it out of the package', () => {
  const text = readFileSync(new URL('../../src/core/no-engine.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /\bimport\b|\bfrom '/);
  assert.deepEqual(holdersOf('/src/core/no-engine.mjs', { tasks: [], engine: [] }), []);
});
