import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyConfig } from '../../src/core/config.mjs';
import { createSession, replaceAt, valueAt } from '../../src/core/session.mjs';

/** A window's logic with scripted answers; `asked` is every question it put. */
function setup(answers = {}) {
  const asked = [];
  const defaults = {
    'app.state': { settings: { language: 'en', theme: 'system' }, person: 'maria', project: null }, 'limits.read': [], 'guides.read': null, 'about.read': null, 'contributors.read': null, 'log.read': [], 'cycle.read': { promotions: [] },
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

test('a new window of an app with a project already open shows all of it', async () => {
  const { session, state } = setup({ 'app.state': { settings: { language: 'en', theme: 'system' }, person: 'maria', project: { name: 'payments', path: '/work/payments' } } });
  await session.start();
  assert.deepEqual([state().saved, state().programs, state().busy, state().status], ['new', { claude: { state: 'absent' } }, false, null]);
});

test('what was said on one page does not follow to the next', async () => {
  const { session, state } = setup({ 'config.save': { errors: [] } });
  await session.start();
  await session.chooseProject();
  await session.save();
  assert.equal(state().status.key, 'config.saved');
  session.show('approvals');
  assert.equal(state().status, null);
});

test('changes that were not saved are lost only when asked twice', async () => {
  let path = '/one';
  const { session, asked, state } = setup({ 'project.choose': () => ({ name: 'x', path }) });
  await session.start();
  await session.chooseProject();
  session.setStore('tools.jira.credential', 'env');
  session.setField('tools.jira.credential.name', 'JIRA_TOKEN');
  session.setStore('tools.jira.credential', '');
  assert.deepEqual([valueAt(state().draft, 'tools.jira.credential'), state().unsaved], [{ store: '', name: '' }, true]);
  path = '/two';
  const before = asked.length;
  await session.chooseProject();
  assert.deepEqual([asked.length, state().status.key, state().project.path], [before, 'config.lose', '/one']);
  await session.chooseProject();
  assert.deepEqual([state().project.path, state().unsaved], ['/two', false]);
});

test('the language can be changed while a check is running', async () => {
  let finish;
  const { session, state } = setup({ 'project.doctor': () => new Promise((resolve) => { finish = resolve; }), 'settings.change': (s) => s });
  const running = session.runDoctor();
  await session.changeSetting('language', 'it');
  assert.deepEqual([state().settings.language, state().busy], ['it', true]);
  finish({ verdict: 'passed' });
  await running;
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

test('an item is added, moved and removed, and the reader goes with it', async () => {
  const { session, state } = setup();
  await session.start();
  await session.chooseProject();
  const names = () => state().draft.environments.map((e) => e.name);
  session.addItem('environments');
  assert.equal(state().focus.id, 'environments.3.name');
  session.setField('environments.3.name', 'pre-production');
  session.moveEarlier('environments', 3);
  assert.deepEqual([names(), state().focus.id], [['development', 'acceptance', 'pre-production', 'production'], 'environments.2.name']);
  session.removeItem('environments', 0);
  assert.deepEqual([names(), state().focus.id, state().status.key], [['acceptance', 'pre-production', 'production'], 'environments', 'config.environments.removed']);
});

test('the log is read when its page is shown, the last first, and read again once deleted', async () => {
  let kept = [{ operation: 'a' }, { operation: 'b' }];
  const { session, state } = setup({ 'log.read': () => kept, 'log.clear': () => { kept = []; } });
  await session.show('about');
  assert.deepEqual(state().log.map((e) => e.operation), ['b', 'a']);
  await session.clearLog();
  assert.deepEqual([state().log, state().status.key, state().focus.id], [[], 'log.cleared', 'log']);
});
