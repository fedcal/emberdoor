/** Pausing, cancelling and opening again a task of Jira (screen E-29, requirement 248). The Jira is invented, the writes are the real ones. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeFor } from '../../src/core/tasks/back.mjs';
import { mapsOf, wordsFor } from '../../src/core/tasks/state-map.mjs';
import { commands } from '../../src/parts/taskBack/computer.mjs';
import { answers, JIRA_PLACE, JIRA_TASK, ME, withPages } from '../tasks/jira-pages.mjs';

const MAP = { provider: 'jira', stepStates: { 'to-do': 'To Do', 'in-development': 'In Progress', stopped: 'On hold', cancelled: 'Dropped' } };
const maps = mapsOf({ found: { state: 'read', text: JSON.stringify(MAP) }, delivery: null });
const step = (id, to, fields = {}) => ({ id, name: `To ${to}`, isAvailable: true, fields, to: { id: `s${id}`, name: to } });
const WANTS = { resolution: { required: true, hasDefaultValue: false, name: 'Resolution' } };
const REASON = 'We wait for the customer';

async function back(it, { delivery = { state: 'in_development', since: null }, status = 'In Progress' } = {}) {
  Object.assign(it.site.jira, { status, transitions: [step('41', 'On hold'), step('51', 'Dropped'), step('61', 'In Progress'), step('71', 'To Do')] });
  await it.store.save([(await it.jira.read(JIRA_TASK)).value]);
  it.given.tasks.facts = {
    async read(id) {
      const task = await it.store.read(id);
      return { task, mapped: wordsFor(maps, task.fields.state.read), analysis: null, approvals: [], delivery, deliveryRead: delivery && { answer: 'known', confirmed: true, change: 'none', released: false }, run: null, me: { provider: 'jira', accountId: ME }, taskNow: null, unread: [] };
    },
  };
  const run = it.run(commands(it.given, { jira: it.jira, mainBranchFile: { read: async () => ({ state: 'read', text: JSON.stringify(MAP) }) } }));
  return (name, more = {}) => run(`taskBack.${name}`, { id: JIRA_TASK, ...more });
}
const stateHere = async (it) => (await it.store.read(JIRA_TASK)).fields.state.read;

test('a pause puts the sign and the reason on Jira, each asked for, and going on puts back the state it had', withPages({}, async (it) => {
  const run = await back(it);
  const view = await run('read');
  assert.deepEqual(view.can, [{ way: 'pause', from: 'In Progress', to: 'On hold' }, { way: 'cancel', from: 'In Progress', to: 'Dropped' }]);
  const shown = await run('prepare', { way: 'pause', reason: REASON });
  assert.deepEqual([shown.state, shown.rows, shown.account, it.site.writes()], ['ready', [{ what: 'state', before: 'In Progress', after: 'On hold' }, { what: 'comment', before: '', after: REASON }], 'Mia', 0]);
  assert.deepEqual(await run('send'), { outcome: 'done', done: ['state', 'comment'], left: [] });
  assert.deepEqual([it.said.dialogs.length, it.site.jira.status, it.site.jira.comments.length, await stateHere(it)], [2, 'On hold', 1, 'On hold']);
  assert.deepEqual((await run('read')).can[0], { way: 'resume', from: 'On hold', to: 'In Progress' });
  await run('prepare', { way: 'resume' });
  assert.deepEqual([(await run('send')).outcome, it.site.jira.status, await stateHere(it)], ['done', 'In Progress', 'In Progress']);
}));

test('a cancelled task of Jira is opened again from the state of "To do"', withPages({}, async (it) => {
  const run = await back(it, { status: 'Dropped', delivery: null });
  assert.deepEqual((await run('read')).can, [{ way: 'restart', from: 'Dropped', to: 'To Do' }]);
  await run('prepare', { way: 'restart' });
  assert.deepEqual([(await run('send')).outcome, it.site.jira.status], ['done', 'To Do']);
}));

test('the page asks Jira nothing before a way is chosen', withPages({}, async (it) => {
  const run = await back(it);
  const before = it.site.jira.seen.length;
  await run('read');
  assert.equal(it.site.jira.seen.length, before);
}));

test('a step that Jira does not offer, that wants something more, or a state that moved: it is said, and nothing is sent', withPages({}, async (it) => {
  const run = await back(it);
  const prepared = () => run('prepare', { way: 'pause', reason: REASON });
  it.site.jira.transitions = [step('61', 'In Progress')];
  assert.deepEqual(await prepared(), { state: 'refused', reason: 'not-allowed', detail: 'not-offered' });
  it.site.jira.transitions = [step('41', 'On hold', WANTS)];
  assert.deepEqual(await prepared(), { state: 'refused', reason: 'not-allowed', detail: 'needs-fields' });
  it.site.jira.transitions = [step('41', 'On hold')];
  it.site.jira.status = 'Reopened';
  assert.deepEqual(await prepared(), { state: 'refused', reason: 'changed', detail: 'changed-by-another' });
  it.site.jira.status = 'On hold';
  assert.deepEqual(await prepared(), { state: 'refused', reason: 'already-so', detail: null });
  it.site.jira.faults['GET /issue/PRE-70/transitions'] = answers({}, 401);
  assert.equal((await prepared()).state, 'refused');
  assert.deepEqual([(await run('send')).outcome, it.site.writes()], ['stale', 0]);
}));

test('when the comment is refused only the comment is done again', withPages({}, async (it) => {
  const run = await back(it);
  it.site.jira.faults['POST /issue/PRE-70/comment'] = answers({}, 403);
  await run('prepare', { way: 'pause', reason: REASON });
  const { done, left } = await run('send');
  assert.deepEqual([done, left, (await run('read')).half], [['state'], ['comment'], { way: 'pause', why: REASON }]);
  delete it.site.jira.faults['POST /issue/PRE-70/comment'];
  await run('prepare', { way: 'rest' });
  assert.deepEqual([(await run('send')).done, it.site.jira.comments.length, it.site.jira.changes.length], [['comment'], 1, 1]);
}));

test('a state of Jira is a name, also one that GitHub gives to an issue, and one that was not read is not said to be missing', () => {
  const task = (read) => ({ id: JIRA_TASK, source: { provider: 'jira', place: JIRA_PLACE, projectItem: null }, fields: { state: { read } } });
  assert.equal(changeFor('pause', { task: task('open'), maps }).from, 'open');
  assert.equal(changeFor('pause', { task: task(null), maps }).state, 'state-unread');
});
