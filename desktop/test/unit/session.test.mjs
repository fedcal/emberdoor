import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openForm } from '../../src/core/delivery-form.mjs';
import { replaceAt, valueAt } from '../../src/core/at.mjs';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession, isWorking } from '../../src/core/session.mjs';
import { connect } from '../../src/main/wiring.mjs';
import { strictTranslator } from '../strict-texts.mjs';
import { PARTS } from '../../src/parts/index.mjs';

const NOT_CHECKED = { verdict: 'not-checked', reason: 'no-check', count: 0 };
/** Long enough for every answer that is there to be used. */
const turn = () => new Promise((resolve) => { setTimeout(resolve, 5); });

/** A window's logic with scripted answers; `asked` is every question it put. */
function setup(answers = {}, parts = PARTS) {
  const asked = [];
  const defaults = {
    'app.state': { settings: { language: 'en', theme: 'system' }, person: 'maria', project: null }, 'guides.read': null, 'about.read': null, 'contributors.read': null, 'log.read': [], 'cycle.read': { promotions: [] },
    'project.choose': { name: 'payments', path: '/work/payments' }, 'config.open': openForm(null), 'project.inspect': { claude: { state: 'absent' } }, 'config.check': NOT_CHECKED, 'jira.read': { state: 'none' },
    'config.review': { outcome: 'shown', review: { id: 1, creates: true, added: 1, removed: 0, lines: [], lost: [] } }, 'config.write': { outcome: 'written', form: openForm(null), delivery: null },
  };
  const heard = new Map();
  const listen = (name, hear) => { heard.set(name, hear); };
  const session = createSession({ parts, listen, ask: async (command, input) => {
    asked.push(command);
    const answer = { ...defaults, ...answers }[command];
    const data = typeof answer === 'function' ? await answer(input) : answer;
    return data?.error ? { ok: false, error: data.error } : { ok: true, data };
  } });
  // Whatever is said has a text, and everything that the text names.
  session.subscribe(() => { const { status } = session.getState(); for (const one of [status?.beside, status]) if (one) strictTranslator('it')(one.key, one.values); });
  return { session, asked, heard, state: session.getState };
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
  assert.deepEqual([state().project.name, state().form.state, state().programs, state().focus.id], ['payments', 'absent',{ claude: { state: 'absent' } }, 'title']);
});

test('a new window of an app with a project already open shows all of it', async () => {
  const { session, state } = setup({ 'app.state': { settings: { language: 'en', theme: 'system' }, person: 'maria', project: { name: 'payments', path: '/work/payments' } } });
  await session.start();
  assert.deepEqual([state().form.state, state().programs, state().busy, state().status], ['absent',{ claude: { state: 'absent' } }, false, null]);
});

test('what was said on one page does not follow to the next', async () => {
  const { session, state } = setup();
  await session.start();
  await session.chooseProject();
  await session.reviewForm();
  await session.writeForm();
  assert.equal(state().status.key, 'form.written');
  session.show('approvals');
  assert.equal(state().status, null);
});

test('changes that were not saved are lost only when asked twice', async () => {
  let path = '/one';
  const { session, asked, state } = setup({ 'project.choose': () => ({ name: 'x', path }) });
  await session.start();
  await session.chooseProject();
  session.setFormField('tenant', 'pay');
  assert.deepEqual([state().form.draft.tenant, state().unsaved], ['pay', true]);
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
  assert.equal(state().status.key, 'error.no-project');
  await session.openClaude();
  assert.deepEqual([state().status.key, state().busy], ['error.unexpected', false]);
});

test('a decision is read back from the cycle, never assumed', async () => {
  const { session, asked, state } = setup({ 'cycle.ask': { outcome: 'refused', reason: 'blocked' } });
  await session.openExample();
  await session.askFor('promo-4', 'approve');
  assert.deepEqual(asked, ['cycle.read', 'cycle.ask', 'cycle.read']);
  assert.deepEqual([state().status.key, state().focus.id], ['approvals.refused.blocked', 'title-promo-4']);
});

test('the log is read when its page is shown, the last first, and read again once deleted', async () => {
  let kept = [{ operation: 'a' }, { operation: 'b' }];
  const { session, state } = setup({ 'log.read': () => kept, 'log.clear': () => { kept = []; } });
  await session.show('about');
  assert.deepEqual(state().log.map((e) => e.operation), ['b', 'a']);
  await session.clearLog();
  assert.deepEqual([state().log, state().status.key, state().focus.id], [[], 'log.cleared', 'log']);
});

test('operations go on side by side: a save during the checks saves, and neither says that the other is over', async () => {
  let finish;
  const { session, asked, state } = setup({ 'project.doctor': () => new Promise((resolve) => { finish = resolve; }) });
  await session.start();
  await session.chooseProject();
  const checks = session.runDoctor();
  session.setFormField('tenant', 'payments');
  await session.reviewForm();
  await session.writeForm();
  assert.deepEqual([asked.slice(-2), state().unsaved, state().status.key, state().busy], [['config.write', 'config.check'], false, 'form.written', true]);
  assert.deepEqual([isWorking(state(), 'project.doctor'), isWorking(state(), 'config.write')], [true, false]);
  await session.runDoctor();
  assert.deepEqual([asked.filter((c) => c === 'project.doctor').length, state().status.key], [1, 'error.busy'], 'the same one twice is said, not dropped in silence');
  session.show('config');
  assert.equal(state().status.key, 'doctor.running', 'what is still going on is said on every page');
  finish({ verdict: 'passed' });
  await checks;
  assert.deepEqual([state().status.key, state().busy], ['doctor.passed', false]);
});

test('a second page is opened while the first is on its way, and the same one twice is not', async () => {
  let finish;
  const { session, asked, state } = setup({ 'delivery.open': () => new Promise((resolve) => { finish = resolve; }) });
  const turn = () => new Promise(setImmediate);
  const first = session.openDeliveryPage('runs');
  const second = session.openDeliveryPage('environment.production');
  await session.openDeliveryPage('runs');
  assert.deepEqual([state().status.key, asked.length], ['error.busy', 1], 'the second waits for the first, and the repeat is refused');
  finish({});
  await turn();
  assert.deepEqual([asked.length, state().busy], [2, true]);
  finish({});
  await Promise.all([first, second]);
  assert.deepEqual([asked, state().status.key, state().busy], [['delivery.open', 'delivery.open'], 'delivery.opened', false]);
});

test('that the file was written stays in sight beside the result of checks that end just after it', async () => {
  let finish;
  const { session, state } = setup({ 'project.doctor': () => new Promise((resolve) => { finish = resolve; }) });
  await session.start();
  await session.chooseProject();
  const write = async () => {
    const checks = session.runDoctor();
    session.setFormField('tenant', 'payments');
    await session.reviewForm();
    await session.writeForm();
    return async (answer) => { finish(answer); await checks; return [state().status?.beside?.key, state().status?.key]; };
  };
  assert.deepEqual(await (await write())({ verdict: 'passed' }), ['form.written', 'doctor.passed']);
  await session.look();
  assert.equal(state().status, null, 'the person started something else');
  assert.deepEqual(await (await write())({ error: 'unexpected' }), ['form.written', 'error.unexpected'], 'a check that broke is no doubt about the file');
  session.closeNotice();
  await session.checkForm();
  assert.equal(state().status.beside, undefined, 'closed is closed');
  const typing = await write();
  session.addFormItem('components');
  session.removeFormItem('components', 0);
  assert.deepEqual([state().status.beside, state().status.key], [undefined, 'form.removed'], 'what is on the page is not the file any more');
  await typing({ verdict: 'passed' });
  const leaving = await write();
  session.show('project');
  assert.deepEqual(await leaving({ verdict: 'passed' }), [undefined, 'doctor.passed']);
});

test('an answer about a project that is no longer open is dropped, and the new one is looked at', async () => {
  const answers = [];
  let path = '/one';
  const { session, state } = setup({ 'project.choose': () => ({ name: 'x', path }), 'project.doctor': () => new Promise((resolve) => { answers.push(resolve); }), 'project.inspect': () => ({ of: path }) });
  await session.start();
  await session.chooseProject();
  const checks = session.runDoctor();
  path = '/two';
  await session.chooseProject();
  assert.deepEqual([state().project.path, state().programs, state().doctor], ['/two', { of: '/two' }, null]);
  answers[0]({ verdict: 'failed', checks: [] });
  await checks;
  assert.deepEqual([state().doctor, state().busy, state().status], [null, false, null]);
});

test('what is read for one project is never shown under the next, not even until its own is there', async () => {
  const cases = {
    'config.open': { late: openForm(null), shown: (state) => state.form, begin: (session) => session.chooseProject() },
    'delivery.read': { late: { state: 'found', of: '/one' }, shown: (state) => state.delivery, begin: (session) => session.chooseProject() },
    'delivery.read again': { late: { state: 'found', of: '/one' }, shown: (state) => state.delivery, begin: async (session, answers) => { const opening = session.chooseProject(); await turn(); answers.shift()({ state: 'absent' }); await opening; return session.show('approvals'); } },
  };
  for (const [name, { late, shown, begin }] of Object.entries(cases)) {
    const answers = [];
    let path = '/one';
    const { session, state } = setup({ 'project.choose': () => ({ name: 'x', path }), [name.split(' ')[0]]: () => new Promise((resolve) => { answers.push(resolve); }) });
    await session.start();
    const first = begin(session, answers);
    await turn();
    path = '/two';
    const second = session.chooseProject();
    await turn();
    assert.equal(state().project.path, '/two', name);
    answers.shift()(late);
    await turn();
    assert.equal(shown(state()), null, name);
    answers.shift()(openForm(null));
    await Promise.all([first, second]);
    assert.notEqual(shown(state()), null, `${name}: its own is shown`);
  }
});

test('a problem with a project that is no longer open is not said', async () => {
  let refuse;
  let path = '/one';
  const { session, state } = setup({ 'project.choose': () => ({ name: 'x', path }), 'project.doctor': () => new Promise((resolve) => { refuse = () => resolve({ error: 'unexpected' }); }) });
  await session.start();
  await session.chooseProject();
  const checks = session.runDoctor();
  path = '/two';
  await session.chooseProject();
  refuse();
  await checks;
  assert.equal(state().status, null);
});

test('two quick choices are both kept', async () => {
  const { session, state } = setup({ 'settings.change': (s) => s });
  await Promise.all([session.changeSetting('language', 'it'), session.changeSetting('theme', 'dark')]);
  assert.deepEqual(state().settings, { ...defaultPreferences('it'), theme: 'dark' });
});

/** A part that nobody else knows: what it adds is in its own declaration. */
const invented = (more) => definePart({
  id: 'invented', state: { count: 0 },
  onNews: { invented: async (kit) => { const reply = await kit.request('invented.read'); if (reply.ok) kit.change({ count: reply.data }); } },
  actions: (kit) => ({ countAgain: () => kit.act('invented.read', undefined, (count) => kit.change({ count })) }), ...more,
});

test('a part adds its state, its actions and its news, and hears what has changed by asking', async () => {
  let count = 7;
  let asks = 0;
  const { session, heard, state } = setup({ 'invented.read': async () => { asks += 1; return count; } }, [...PARTS, invented()]);
  await session.start();
  assert.equal(state().count, 0);
  heard.get('invented')(1);
  await new Promise(setImmediate);
  assert.equal(state().count, 7);
  count = 9;
  for (let i = 0; i < 50; i += 1) heard.get('invented')(i);
  await new Promise(setImmediate);
  assert.deepEqual([state().count, asks], [9, 3], 'a storm of news asks twice, not fifty times');
  await session.countAgain();
  assert.equal(state().status, null);
});

test('two parts cannot have the same name for something, and a part has to be whole', () => {
  assert.throws(() => setup({}, [...PARTS, invented({ state: { cycle: 1 } })]), /same state: cycle/);
  assert.throws(() => setup({}, [...PARTS, invented({ actions: () => ({ writeForm() {} }) })]), /same action: writeForm/);
  for (const wrong of [{ id: 'Not a name' }, { place: 'main' }, { place: 'main', screen: () => {} }, { place: 'foot', icon: 'M0 0', screen: () => {} }, { screen: () => {} }, { place: 'ceiling', screen: () => {} }, { quiet: ['x.y'] }]) assert.throws(() => invented(wrong), /the part /, JSON.stringify(wrong));
});

test('an answer that is not about the project is kept when another project is opened meanwhile', async () => {
  let finish;
  let used = 0;
  const { session, state } = setup({ 'invented.read': () => new Promise((resolve) => { finish = resolve; }) }, [...PARTS, invented({ onNews: {}, commands: ['invented.read'], actions: (kit) => ({ countAgain: () => kit.act('invented.read', undefined, () => { used += 1; }) }) })]);
  await session.start();
  const counting = session.countAgain();
  await session.chooseProject();
  assert.ok(state().project);
  finish(1);
  await counting;
  assert.equal(used, 1);
});

test('news that comes while the same thing is being read is read after it, not refused and not overwritten', async () => {
  const handlers = new Map();
  let count = 1;
  const waiting = [];
  const part = invented({ commands: ['invented.read'], onStart: async (kit) => { const reply = await kit.request('invented.read'); if (reply.ok) kit.change({ count: reply.data }); } });
  connect({ ipc: { handle: (name, handler) => handlers.set(name, handler) }, isTrusted: () => true, log: () => {}, note: async () => {}, parts: [part], commands: {
    'invented.read': async () => { const seen = count; await new Promise((resolve) => { waiting.push(resolve); }); return seen; },
    'app.state': async () => ({ settings: { language: 'en', theme: 'system' }, person: 'maria', version: '0.0.0', project: null }),
  } });
  const heard = new Map();
  const session = createSession({ parts: [definePart({ id: 'page', place: 'main', icon: 'M0 0', screen: () => {} }), part], ask: (name, input) => handlers.get(name)({}, input), listen: (name, hear) => heard.set(name, hear) });
  const started = session.start();
  await new Promise(setImmediate);
  count = 2;
  heard.get('invented')(1);
  await new Promise(setImmediate);
  waiting.shift()();
  await started;
  await new Promise(setImmediate);
  assert.equal(waiting.length, 1, 'it asks again once the first answer is there');
  waiting.shift()();
  await new Promise(setImmediate);
  assert.equal(session.getState().count, 2);
});

test('the window is what the computer says: after a request, and after news of a change made elsewhere', async () => {
  let now = { zoom: 125, zooms: [100, 125, 150], fullScreen: false };
  const { session, heard, state } = setup({ 'display.read': () => now, 'display.change': ({ zoom }) => (zoom === 'in' ? { ...now, zoom: 150 } : { error: 'unexpected' }) });
  await session.start();
  assert.equal(state().display.zoom, 125);
  await session.changeDisplay({ zoom: 'in' });
  assert.equal(state().display.zoom, 150);
  await session.changeDisplay({ zoom: 7 });
  assert.equal(state().display.zoom, 150, 'a refusal changes nothing');
  now = { ...now, fullScreen: true };
  await heard.get('display')(1);
  assert.deepEqual(state().display, now);
});
