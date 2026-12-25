/** The kind of a task from GitHub and the names of its people (interface 1.1). Every answer of the platform here is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubRead } from '../../src/computer/tasks/github-read.mjs';
import { pathsOf } from '../../src/core/tasks/github-paths.mjs';
import { keptWith, taskOfIssue, withComments } from '../../src/core/tasks/github-task.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { printed } from '../github.mjs';

const REPO = 'acme/room-booking';
const AT = '2026-12-25T12:00:00Z';
const issue = (number, more = {}) => ({
  number, title: `Task ${number}`, body: 'Words', state: 'open', state_reason: null, updated_at: '2026-12-20T10:00:00Z',
  html_url: `https://github.com/${REPO}/issues/${number}`, assignees: [], labels: [], milestone: null, comments: 0, ...more,
});
const note = (id) => ({ id, body: 'Soon', user: { id: 9919 }, created_at: '2026-12-22T09:10:00Z' });

test('has the kind that GitHub gives it, in its own word, and no kind when GitHub says none', () => {
  const fields = (more) => taskOfIssue(issue(1, more), { repository: REPO, at: AT }).fields;
  assert.deepEqual(fields({ type: { id: 1, name: 'Feature' } }).kind, { read: 'Feature' });
  for (const none of [{}, { type: null }, { type: {} }, { type: { name: '' } }, { type: { name: 4 } }, { type: 'Bug' }, { labels: [{ name: 'bug' }] }]) assert.equal(Object.hasOwn(fields(none), 'kind'), false, JSON.stringify(none));
});

test('names its people as GitHub does: the name when it gives one, else the login, and nobody else', () => {
  const task = (assignees) => taskOfIssue(issue(1, { assignees, user: { id: 5, login: 'who-opened-it' } }), { repository: REPO, at: AT });
  assert.deepEqual(task([{ id: 7, login: 'maria', name: 'Maria Bianchi' }, { id: 8, login: 'luca', name: '' }, { id: 9 }]).names, { 7: 'Maria Bianchi', 8: 'luca' });
  assert.equal(Object.hasOwn(task([]), 'names'), false);
  const read = withComments(task([{ id: 7, login: 'maria' }]), [note(1), { ...note(2), user: { id: 8, login: 'luca' } }, { ...note(3), user: null }], true);
  assert.deepEqual([read.names, problemsOf(read)], [{ 7: 'maria', 8: 'luca' }, []]);
  assert.deepEqual(read.comments.map(({ author }) => author), ['9919', '8', '']);
});

test('after a second reading there is a name for the people of the record and for no other, and only the kind of now', () => {
  const of = (more, comments = []) => withComments(taskOfIssue(issue(1, more), { repository: REPO, at: AT }), comments, true);
  const [maria, luca] = [{ id: 7, login: 'maria' }, { id: 8, login: 'luca' }];
  const before = of({ assignees: [maria], type: { name: 'Bug' } }, [{ ...note(1), user: luca }]);
  const left = keptWith(before, of({ assignees: [{ id: 9, login: 'sara' }] }));
  assert.deepEqual([left.names, Object.hasOwn(left.fields, 'kind'), problemsOf(left)], [{ 9: 'sara' }, false, []]);
  const unread = taskOfIssue(issue(1, { assignees: [{ ...maria, login: 'maria-b' }], comments: 1, type: { name: 'Task' } }), { repository: REPO, at: AT });
  const kept = keptWith(before, unread);
  assert.deepEqual([kept.names, kept.fields.kind, problemsOf(kept)], [{ 7: 'maria-b', 8: 'luca' }, { read: 'Task' }, []], 'the comments that stay keep who wrote them');
  const mine = { ...before, fields: { ...before.fields, assignees: { read: ['7'], base: ['7'], mine: ['8'] }, kind: { read: 'Bug', base: 'Bug', mine: 'Task' } } };
  const changed = keptWith(mine, of({ assignees: [] }));
  assert.deepEqual([changed.names, changed.fields.kind, problemsOf(changed)], [{ 7: 'maria', 8: 'luca' }, { read: null, base: 'Bug', mine: 'Task' }, []], 'what the person wrote is not lost');
  assert.equal(Object.hasOwn(keptWith(before, of({ assignees: [] })), 'names'), false);
});

test('a page of the list is the one object of interface 2.1, with whole records', async () => {
  const PATHS = pathsOf(REPO);
  const first = { offset: 0, size: 50, since: null };
  const closed = issue(3, { state: 'closed', updated_at: '2026-01-01T00:00:00Z' });
  const answers = {
    [PATHS.issues({ ...first, since: '2026-09-26T12:00:00Z' }, 'recent')]: [issue(1, { type: { name: 'Bug' }, comments: 1, assignees: [{ id: 7, login: 'maria' }] }), issue(2, { pull_request: {} }), closed],
    [PATHS.comments(1, 1)]: [{ ...note(1), user: { id: 8, login: 'luca' } }],
  };
  const start = async (args) => (answers[args.at(-1)] ? printed(200, answers[args.at(-1)]) : printed(404, {}));
  const given = { project: { folder: () => '/work/x' }, delivery: { read: async () => ({ state: 'found', repository: REPO }) }, env: {}, workbench: {} };
  const platform = createGithubRead(given, { find: async () => start, now: () => new Date(AT) });
  const calls = [];
  const { state } = await platform.list(REPO, { much: 'recent' }, async (...all) => { calls.push(all); }, new AbortController().signal);
  assert.deepEqual([state, calls.length, calls[0].length], ['ok', 1, 1]);
  const [[page]] = calls;
  assert.deepEqual([Object.keys(page).sort(), page.read, page.tasks.length], [['entries', 'from', 'read', 'tasks'], 1, 1]);
  assert.deepEqual(page.entries.map(({ key, kind, task }) => [key, kind, task?.key ?? null]), [['1', 'task', '1'], ['2', 'leftOut', null], ['3', 'outside', '3']]);
  const [task] = page.tasks;
  assert.deepEqual([task.fields.kind, task.names, problemsOf(task)], [{ read: 'Bug' }, { 7: 'maria', 8: 'luca' }, []]);
});
