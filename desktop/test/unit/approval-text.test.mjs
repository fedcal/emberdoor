/** Before a yes the text of the task is read again on its own platform: what stops it, what does not, and what the page says of it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvalsWorld } from '../tasks/approvals.mjs';
import { taskFrom } from '../tasks/platform.mjs';

test('the text of a task of Jira is read again too, before the dialog and after it, and without it there is no yes', async () => {
  const jira = (more = {}) => ({ ...taskFrom({ provider: 'jira', place: 'example.atlassian.net/PRE', sourceId: 'PRE-70' }), ...more });
  const world = () => approvalsWorld({ task: jira() });
  assert.deepEqual(await world().approve(), { outcome: 'done' });
  const other = (text) => ({ ...jira(), fields: { ...jira().fields, text: { read: text } } });
  const rows = [
    ['another text', { platformTask: other('Another.') }, { reason: 'task-changed' }], ['a text that Jira did not show', { platformTask: other(null) }, { reason: 'task-not-read' }],
    ['a text that is not whole', { platformTask: jira({ unread: ['text: nested too deeply'] }) }, { reason: 'task-not-read' }], ['another task', { platformTask: { ...jira(), id: 'jira:example.atlassian.net/PRE#PRE-71' } }, { reason: 'task-not-read' }],
    ['a key that is refused', { answer: { state: 'not-read', reason: 'not-signed-in', detail: 'key-refused' } }, { reason: 'task-not-read', detail: 'key-refused' }],
  ];
  for (const [what, state, why] of rows) {
    const before = Object.assign(world(), state);
    assert.deepEqual([await before.approve(), before.dialogs.length, before.here], [{ outcome: 'refused', ...why }, 0, []], what);
    const after = world();
    after.onAsk = () => Object.assign(after, state);
    assert.deepEqual([await after.approve(), after.dialogs.length, after.here], [{ outcome: 'refused', ...why }, 1, []], `${what}, under the dialog`);
  }
  const some = Object.assign(world(), { answer: { state: 'partial', value: jira({ unread: ['comments'] }), reason: 'too-large' } });
  assert.deepEqual(await some.approve(), { outcome: 'done' }, 'the comments are no part of what is approved');
});

test('the conditions that only the app keeps are no change of the platform', async () => {
  const task = taskFrom();
  const world = approvalsWorld({ task: { ...task, fields: { ...task.fields, conditions: { read: ['The day shows who came'] } } } });
  world.platformTask = taskFrom({ text: 'Another.' });
  assert.notEqual(world.platformTask.fields.text.read, task.fields.text.read);
  assert.deepEqual(await world.approve(), { outcome: 'refused', reason: 'task-changed' }, 'another text still stops it');
  world.platformTask = task;
  assert.deepEqual(await world.approve(), { outcome: 'done' });
});

test('the page says when a part of the text has no words that can be compared', async () => {
  const look = (unread) => approvalsWorld({ task: { ...taskFrom({ provider: 'jira', place: 'example.atlassian.net/PRE', sourceId: 'PRE-70' }), unread } }).look();
  assert.deepEqual([(await look(['comments'])).hasUnseen, (await look(['text: media'])).hasUnseen], [false, true]);
});
