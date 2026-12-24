import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyConfig } from '../../src/core/config.mjs';
import { createSession, replaceAt, valueAt } from '../../src/core/session.mjs';

/** A window's logic with scripted answers; `asked` is every question it put. */
function setup(answers = {}) {
  const asked = [];
  const defaults = {
    'app.state': { settings: { language: 'en', theme: 'system' }, person: 'maria', project: null }, 'limits.read': [], 'guides.read': null, 'cycle.read': { promotions: [] },
    'project.choose': { name: 'payments', path: '/work/payments' }, 'config.load': { state: 'new', config: emptyConfig() }, 'project.inspect': { claude: { state: 'absent' } },
  };
  const session = createSession(async (command, input) => {
    asked.push(command);
    const answer = { ...defaults, ...answers }[command];
    const data = typeof answer === 'function' ? await answer(input) : answer;
    return data?.error ? { ok: false, error: data.error } : { ok: true, data };
  });
  return { session, asked, state: session.getState };
}

test('a text is replaced in a copy, at any depth', () => {
  const before = { tools: { jira: { site: 'a' } }, approvers: [{ name: 'x' }] };
  assert.equal(valueAt(replaceAt(before, 'tools.jira.site', 'b'), 'tools.jira.site'), 'b');
  assert.deepEqual(replaceAt(before, 'approvers.0.name', 'y').approvers, [{ name: 'y' }]);
  assert.deepEqual(before, { tools: { jira: { site: 'a' } }, approvers: [{ name: 'x' }] });
  assert.equal(valueAt(before, 'approvers.3.name'), '');
});

test('opening a project loads its configuration, looks for the programs and moves the reader to the title', async () => {
  const { session, state } = setup();
  await session.start();
  await session.chooseProject();
  assert.deepEqual([state().project.name, state().saved, state().programs, state().focus.id], ['payments', 'new', { claude: { state: 'absent' } }, 'title']);
});

test('a problem is said, and an answer that never comes back is a problem too', async () => {
  const { session, state } = setup({ 'project.doctor': { error: 'no-project' }, 'project.startClaude': () => { throw new Error('gone'); } });
  await session.runDoctor();
  assert.deepEqual(state().status, { key: 'error.no-project' });
  await session.openClaude();
  assert.deepEqual([state().status, state().busy], [{ key: 'error.unexpected' }, false]);
});

test('a refused configuration moves the reader to the errors, and a saved one says so', async () => {
  let errors = [{ field: 'tenant.id', code: 'slug' }];
  const { session, state } = setup({ 'config.save': () => ({ errors }) });
  await session.start();
  await session.chooseProject();
  session.setField('tenant.id', 'Not a slug');
  await session.save();
  assert.deepEqual([state().errors, state().focus.id], [errors, 'config-errors']);
  errors = [];
  await session.save();
  assert.deepEqual([state().errors, state().status.key, state().saved], [[], 'config.saved', 'saved']);
});

test('a decision is read back from the cycle, never assumed', async () => {
  const { session, asked, state } = setup({ 'cycle.ask': { outcome: 'refused', reason: 'blocked' } });
  await session.askFor('promo-4', 'approve');
  assert.deepEqual(asked, ['cycle.ask', 'cycle.read']);
  assert.deepEqual([state().status.key, state().focus.id], ['approvals.refused.blocked', 'title-promo-4']);
});
