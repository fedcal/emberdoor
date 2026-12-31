/** What a person changed here in a task of Jira, sent through the one path for writing (slice J2). The Jira is invented, the program and the writes are the real ones. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { written } from '../../src/core/tasks/merge-fields.mjs';
import { canBeSent, changesOf } from '../../src/parts/taskSync/changes.mjs';
import { commands } from '../../src/parts/taskSync/computer.mjs';
import { JIRA_TASK, ME, withPages } from '../tasks/jira-pages.mjs';

const OTHER = '5b10a2844c20165700ede22h';

/** The task as it was read, with what the person changed after that, where the app keeps it. */
async function changed(it, values) {
  const { value: read } = await it.jira.read(JIRA_TASK);
  await it.store.save([Object.entries(values).reduce((task, [name, value]) => written(task, name, value), read)]);
  const run = it.run(commands(it.given, { platforms: { jira: it.jira }, now: it.site.now }));
  const call = (name, more = {}) => run(`taskSync.${name}`, { id: JIRA_TASK, ...more });
  return { call, field: async (name) => (await it.store.read(JIRA_TASK)).fields[name], send: async () => { const { preview } = await call('prepare'); return call('send', { preview: preview.id }); } };
}

test('only what the program can write goes: one person and a state, and never a title, a text or a label', withPages({}, async (it) => {
  const { call } = await changed(it, { title: 'B', text: 'y', labels: ['x'], assignees: [ME], state: 'In Progress' });
  const { toSend } = await call('state');
  assert.deepEqual(Object.fromEntries(toSend.map((one) => [one.name, one.canBeSent])), { title: false, text: false, labels: false, assignees: true, state: true });
  const task = await it.store.read(JIRA_TASK);
  assert.deepEqual(changesOf(task).map(({ change }) => [change.kind, change.with]), [['assignee', { from: null, to: ME }], ['state', { from: 'To Do', to: 'In Progress' }]]);
  assert.equal(canBeSent(written(task, 'assignees', [ME, OTHER]), 'assignees'), false, 'Jira has one person for a task');
}));

test('one thing at a time: shown whole, asked, sent once, and the copy here has it', withPages({}, async (it) => {
  const { call, field, send } = await changed(it, { assignees: [ME], state: 'In Progress' });
  const { state, preview } = await call('prepare');
  assert.deepEqual([state, preview.account, preview.calls.map(({ what, before, after }) => [what, before, after]), it.site.writes()], ['ready', 'Mia', [['assignees', null, 'Mia']], 0]);
  assert.deepEqual([(await call('send', { preview: preview.id })).outcome, it.said.dialogs.length, it.site.writes()], ['done', 1, 1]);
  assert.deepEqual([await field('assignees'), (await field('state')).mine], [{ read: [ME] }, 'In Progress']);
  assert.equal((await send()).outcome, 'done');
  assert.deepEqual([it.site.jira.assignee, it.site.jira.status, it.site.writes(), await field('state'), (await call('state')).toSend], [ME, 'In Progress', 2, { read: 'In Progress' }, []]);
}));

test('a no sends nothing and the change stays', withPages({}, async (it) => {
  const { field, send } = await changed(it, { state: 'In Progress' });
  it.said.answers = [false];
  assert.deepEqual([(await send()).outcome, it.site.writes(), (await field('state')).mine], ['cancelled', 0, 'In Progress']);
}));

test('what somebody changed meanwhile stops it, before the preview and after it', withPages({}, async (it) => {
  const { call, field } = await changed(it, { state: 'In Progress' });
  const { preview } = await call('prepare');
  it.site.jira.status = 'Reopened';
  const { outcome, calls } = await call('send', { preview: preview.id });
  assert.deepEqual([outcome, calls[0].reason, it.site.writes(), (await field('state')).mine], ['refused', 'changed', 0, 'In Progress']);
  assert.deepEqual(await call('prepare'), { state: 'no', reason: 'changed', detail: 'changed-by-another' });
}));

test('a state goes only by a step that Jira offers now, and no other one is tried', async () => {
  for (const [to, detail] of [['Done', 'needs-fields'], ['Nowhere', 'not-offered']]) {
    await withPages({}, async (it) => {
      const { call } = await changed(it, { state: to });
      assert.deepEqual([await call('prepare'), it.site.writes()], [{ state: 'no', reason: 'not-allowed', detail }, 0]);
    })();
  }
});

test('when Jira does not answer nothing is prepared, with why', withPages({}, async (it) => {
  const { call } = await changed(it, { state: 'In Progress' });
  it.site.jira.faults['GET /myself'] = (res) => { res.writeHead(401); res.end('{}'); };
  assert.deepEqual(await call('prepare'), { state: 'no', reason: 'not-signed-in', detail: 'key-refused' });
}));
