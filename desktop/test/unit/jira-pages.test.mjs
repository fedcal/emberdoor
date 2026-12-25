/** The pages of one task with Jira (slices W2, W3, W4 and J2), over the real records and the program of the product. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { written } from '../../src/core/tasks/merge-fields.mjs';
import { commands as sync } from '../../src/parts/taskSync/computer.mjs';
import { answers, issue, JIRA_TASK, onJira, withPages } from '../tasks/jira-pages.mjs';

/** With the task PRE-70 kept here as Jira gives it. */
async function kept(it) {
  const { value } = await it.jira.read(JIRA_TASK);
  await it.store.save([value]);
  return value;
}

test('a task of Jira is read again: what changed there is said, and what was written here stays and is not sent', withPages({}, async (it) => {
  await kept(it);
  await it.store.save([written(await it.store.read(JIRA_TASK), 'title', 'My title')]);
  it.site.jira.faults['GET /issue/PRE-70'] = answers({ ...issue(70, 'In Progress'), fields: { ...issue(70, 'In Progress').fields, summary: 'Show who did not come' } });
  const run = it.run(sync(it.given, { platforms: { jira: it.jira }, now: it.site.now }));
  const view = await run('taskSync.read', { id: JIRA_TASK });
  assert.deepEqual([view.state, view.provider, view.last.state], ['read', 'jira', 'ok']);
  assert.ok(view.last.changed.some(({ name, now }) => name === 'state' && now === 'In Progress'));
  assert.equal((await it.store.read(JIRA_TASK)).fields.title.mine, 'My title');
  assert.deepEqual([...view.toSend, ...view.conflicts].map(({ name, canBeSent = false }) => [name, canBeSent]), [['title', false]]);
}));

test('when Jira refuses the key the copy stays, with the word that says which of the things is missing', async () => {
  const it = await onJira();
  await kept(it);
  it.site.jira.faults['GET /myself'] = answers({}, 401);
  const view = await it.run(sync(it.given, { platforms: { jira: it.jira }, now: it.site.now }))('taskSync.read', { id: JIRA_TASK });
  it.close();
  assert.deepEqual([view.last.state, view.last.reason, view.last.detail, view.state], ['not-read', 'not-signed-in', 'key-refused', 'read']);
});
