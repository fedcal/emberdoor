import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { assemble, connect } from '../../src/main/wiring.mjs';

/** The real commands over the real cycle, reached as the window reaches them. */
function setup({ says = false, isTrusted = () => true, inspect = async () => ({}) } = {}) {
  const cycle = createDemoCycle();
  const handlers = new Map();
  const commands = assemble({
    cycle, person: 'maria', askPerson: async () => says, about: {}, guides: null, onSettings: () => {}, settings: { get: () => ({}), change: async (c) => c },
    store: { load: async () => ({}), save: async () => ({ errors: [] }) }, workbench: { inspect, doctor: async () => ({}) },
    chooseFolder: async () => '/p', openClaude: async () => ({}), openPage: async () => {},
  });
  connect({ ipc: { handle: (name, handler) => handlers.set(name, handler) }, commands, isTrusted, log: () => {} });
  return { handlers, ask: (name, input) => handlers.get(name)({}, input), standing: () => cycle.read().promotions.map((p) => p.status) };
}

test('no command decides: called with everything a decision needs, each one leaves all of them waiting', async () => {
  const { handlers, ask, standing } = setup();
  assert.ok(handlers.size > 10);
  for (const name of handlers.keys()) for (const id of ['promo-3', 'promo-4', 'promo-5']) for (const decision of ['approve', 'reject']) {
    await ask(name, { id, revision: 1, decision, person: 'maria', answer: true, response: 1 });
    assert.deepEqual(standing(), ['waiting', 'waiting', 'waiting'], name);
  }
});

test('with the yes of the person the same path does decide, so the test above can fail', async () => {
  const { ask, standing } = setup({ says: true });
  await ask('cycle.ask', { id: 'promo-3', decision: 'approve' });
  assert.deepEqual(standing(), ['approved', 'waiting', 'waiting']);
});

test('a message from anywhere else is refused before any command runs', async () => {
  let ran = 0;
  const { handlers, ask, standing } = setup({ says: true, isTrusted: () => false, inspect: async () => { ran += 1; } });
  for (const name of handlers.keys()) assert.deepEqual(await ask(name, { id: 'promo-3', decision: 'approve' }), { ok: false, error: 'unexpected' }, name);
  assert.deepEqual([ran, standing()], [0, ['waiting', 'waiting', 'waiting']]);
});

test('a command that is still running is not started again', async () => {
  let finish;
  const { ask } = setup({ inspect: () => new Promise((resolve) => { finish = resolve; }) });
  await ask('project.choose');
  const first = ask('project.inspect');
  assert.deepEqual(await ask('project.inspect'), { ok: false, error: 'busy' });
  finish({});
  assert.equal((await first).ok, true);
});
