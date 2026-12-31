/** Taking a task of Jira (screen E-09, slice J2): one person, and only a step that Jira offers now. The Jira is invented, the writes are the real ones. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isJiraChange } from '../../src/core/tasks/jira-task.mjs';
import { mapsOf } from '../../src/core/tasks/state-map.mjs';
import { takeOf } from '../../src/core/tasks/take.mjs';
import { commands } from '../../src/parts/taskTake/computer.mjs';
import { answers, issue, JIRA_PLACE, JIRA_TASK, ME, withPages } from '../tasks/jira-pages.mjs';

const MAP = { provider: 'jira', stepStates: { 'in-analysis': 'In Progress' } };
const maps = mapsOf({ found: { state: 'read', text: JSON.stringify(MAP) }, delivery: null });
const START = { id: '21', name: 'Start', to: 'In Progress', needs: [] };
const OTHER = '5b10a2844c20165700ede22h';
const me = { provider: 'jira', accountId: ME };
const task = ({ state = 'To Do', assignees = [] } = {}) => ({ id: JIRA_TASK, key: 'PRE-70', source: { provider: 'jira', place: JIRA_PLACE, projectItem: null }, fields: { title: { read: 'Export' }, state: { read: state }, assignees: { read: assignees } } });

test('the change of the person names one, and that of the state names the step that Jira offers', () => {
  const { state, changes } = takeOf({ task: task(), me, maps, offered: [START] });
  assert.deepEqual([state, changes.map((one) => one.with)], ['ready', [{ from: null, to: ME }, { transition: '21', from: 'To Do', to: 'In Progress' }]]);
  assert.ok(changes.every(isJiraChange));
  assert.deepEqual(takeOf({ task: task({ assignees: [OTHER] }), me, maps, offered: [START], takeOver: true }).changes[0].with, { from: OTHER, to: ME });
  assert.equal(takeOf({ task: task({ assignees: [OTHER] }), me, maps, offered: [START] }).state, 'taken');
  assert.equal(takeOf({ task: task({ assignees: [ME], state: 'In Progress' }), me, maps, offered: [] }).state, 'mine');
});
test('a step that Jira does not offer, or for which it wants something more, stops all of it, and no other is tried', () => {
  assert.deepEqual([takeOf({ task: task(), me, maps, offered: [{ ...START, to: 'Done' }] }).state, takeOf({ task: task(), me, maps, offered: [{ ...START, needs: ['Resolution'] }] }).state], ['not-offered', 'needs-fields']);
  assert.equal(takeOf({ task: task(), me, maps, offered: [{ ...START, id: '9', needs: ['Resolution'] }, START] }).changes[1].with.transition, '21', 'of two that lead there, the one that can be done');
});

const FACTS = { mapped: null, analysis: null, approvals: null, delivery: null, run: null, me, taskNow: null, unread: [] };
async function taking(it, { map = MAP } = {}) {
  it.site.jira.faults['GET /issue/PRE-70'] = undefined;
  await it.store.save([(await it.jira.read(JIRA_TASK)).value]);
  it.given.tasks.facts = { give: (name, read) => { it.givers = { ...it.givers, [name]: read }; }, read: async (id) => ({ ...FACTS, task: await it.store.read(id) }) };
  const run = it.run(commands(it.given, {
    githubRead: { abilities: async () => { throw new Error('GitHub is not asked'); }, read: async () => { throw new Error('GitHub is not asked'); } }, jira: it.jira, card: async () => { throw new Error('there is no card'); }, clock: () => 0,
    mainBranchFile: { read: async (folder, name) => (name === 'tracker.json' ? { state: 'read', text: JSON.stringify(map) } : { state: 'absent', text: null }) }, rulesOf: () => ({ wasRead: true, limits: { openTasksEach: null } }),
  }));
  return (name, more = {}) => run(`taskTake.${name}`, { id: JIRA_TASK, ...more });
}

test('it is shown, asked for each thing, sent once each, and the copy here has what Jira has', withPages({}, async (it) => {
  const run = await taking(it);
  const view = await run('read');
  assert.deepEqual([view.state, view.account, view.rows], ['ready', 'Mia', [{ what: 'assignees', before: '', after: 'Mia' }, { what: 'state', before: 'To Do', after: 'In Progress' }]]);
  assert.equal(it.site.writes(), 0);
  assert.deepEqual(await run('take'), { outcome: 'done', done: ['assignee', 'state'], alone: [] });
  assert.deepEqual([it.said.dialogs.length, it.site.writes(), it.site.jira.assignee, it.site.jira.status], [2, 2, ME, 'In Progress']);
  const { fields, names } = await it.store.read(JIRA_TASK);
  assert.deepEqual([fields.assignees.read, fields.state.read, names], [[ME], 'In Progress', { [ME]: 'Mia' }], 'the only name that Jira gives');
  assert.deepEqual(await it.givers.me(await it.store.read(JIRA_TASK)), me);
}));

test('a state that somebody changed meanwhile is said, and somebody who took it before the second write stops it', withPages({}, async (it) => {
  const run = await taking(it);
  it.site.jira.status = 'Reopened';
  const { state, moved } = await run('read');
  assert.deepEqual([state, moved], ['ready', { from: 'To Do', to: 'Reopened', isState: true }]);
  // As soon as the first change is kept, somebody else takes it.
  it.given.tell = () => { it.site.jira.assignee = OTHER; };
  const answer = await run('take');
  assert.deepEqual([answer.outcome, answer.done, answer.left, answer.detail, it.site.writes()], ['refused', ['assignee'], ['state'], 'changed-by-another', 1]);
}));

test('without a state for the step nothing is planned; a refused key is said', withPages({}, async (it) => {
  assert.equal((await (await taking(it, { map: { stepStates: {} } }))('read')).state, 'no-map');
  it.site.jira.faults['GET /issue/PRE-70'] = answers(issue(70, 'To Do'));
  it.site.jira.faults['GET /myself'] = answers({}, 401);
  const run = it.run(commands(it.given, { jira: it.jira, clock: () => 0, mainBranchFile: { read: async () => ({ state: 'absent', text: null }) } }));
  const view = await run('taskTake.read', { id: JIRA_TASK });
  assert.deepEqual([view.state, view.reason, view.detail], ['unread', 'not-signed-in', 'key-refused']);
}));
