/** Two tasks or two comments with the same words are never told apart by them: what never arrived is not taken for the other one (T32). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubWrite } from '../../src/computer/tasks/github-write.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { createGithub, givenOf, PLACE, TASK, USERS } from '../tasks/github.mjs';
import { app, MOVE } from '../tasks/writes-app.mjs';

const MINUTE = 60_000;
const make = (title, text = '') => ({ kind: 'create', place: PLACE, target: null, with: { title, text, project: null } });
const SAY = { kind: 'comment', place: PLACE, target: TASK, with: { text: 'Done' } };
const [ONE, TWO] = [{ task: 'local:#LOCAL-t7kq4m' }, { task: 'local:#LOCAL-aaaaaa' }];

/** The whole path, over the invented GitHub. */
function whole() {
  const github = createGithub();
  const writer = createGithubWrite(givenOf(), { startProgram: github.startProgram, now: () => new Date(github.clock.at), wait: async () => {} });
  return { ...app({ writer, clock: github.clock }), github, wait: (minutes) => { github.clock.at += minutes * MINUTE; } };
}
const said = ({ outcome, calls: [{ detail, made, candidates }] }) => [outcome, detail, made, candidates];

test('a new task that never arrived is not taken for another one with its title: the person sees it as one that may be', async () => {
  const s = whole();
  s.github.issues.set(74, s.github.issue(74, { title: 'Fix the login', user: USERS.octocat, created_at: s.github.at(), updated_at: s.github.at() }));
  s.wait(1);
  s.github.fate = 'lost-before';
  const { writeId } = await s.press(make('Fix the login', 'x'), ONE);
  s.wait(6);
  const looked = await s.writes.look(writeId);
  assert.deepEqual(said(looked), ['unknown', 'may-be-ours', undefined, ['74']]);
  assert.deepEqual((await s.writes.open()).writes[0].calls[0].candidates, ['74'], 'also after a restart');
  assert.equal(await s.writes.letGo(writeId), 'let-go');
  assert.ok(s.said.dialogs.at(-1).lines.some(([, values]) => values?.numbers === '74'), 'and in the dialog, before it is forgotten');
});

test('a new task that did arrive, and whose number nobody told, is not called done either', async () => {
  const s = whole();
  s.github.fate = 'lost-after';
  const { writeId } = await s.press(make('Fix the login'), ONE);
  assert.deepEqual(said(await s.writes.look(writeId)), ['unknown', 'may-be-ours', undefined, ['74']]);
  s.github.issues.set(80, { ...s.github.issues.get(74), number: 80 });
  s.github.issues.set(81, { ...s.github.issues.get(74), number: 81, title: 'Other' });
  assert.deepEqual(said(await s.writes.look(writeId)), ['unknown', 'may-be-ours', undefined, ['74', '80']]);
});

test('two new tasks with one title wait for each other, also when each is of a local task of its own', async () => {
  const s = whole();
  s.github.fate = 'lost-before';
  const first = await s.press(make('Fix the login', 'a'), ONE);
  const { detail, writeId } = await s.writes.prepare(make(' fix the Login', 'b'), TWO);
  assert.deepEqual([detail, writeId], ['one-is-unknown', first.writeId]);
  assert.equal((await s.press(make('Another one'), TWO)).outcome, 'done');
});

test('the same comment again: the number that the first one has is not offered for the second', async () => {
  const s = whole();
  const first = await s.press(SAY);
  assert.deepEqual([first.outcome, first.calls[0].made], ['done', '900']);
  s.wait(1);
  s.github.fate = 'lost-before';
  const { writeId } = await s.press(SAY);
  s.wait(6);
  assert.deepEqual(said(await s.writes.look(writeId)), ['unknown', 'not-seen', undefined, undefined]);
  s.github.comments.push({ id: 950, user: USERS.octocat, body: 'By hand', created_at: s.github.at() });
  assert.deepEqual(said(await s.writes.look(writeId)), ['unknown', 'may-be-ours', undefined, ['950']]);
});

test('a line of the history that is not one of a write does not stop a look', async () => {
  const s = whole();
  s.github.fate = 'lost-before';
  const { writeId } = await s.press(SAY);
  for (const [id, write] of [['w-1', null], ['w-2', { place: 7, calls: [] }], ['w-3', { place: PLACE }], ['w-4', { place: PLACE, calls: [null, { what: 'comment', made: 5 }] }]]) await s.history.add(TASK, { what: 'write', id, write });
  s.wait(6);
  assert.deepEqual(said(await s.writes.look(writeId)), ['unknown', 'not-seen', undefined, undefined]);
});

test('more than can be shown are named in part, and the dialog says that there are more', async () => {
  const s = whole();
  s.github.fate = 'lost-before';
  const { writeId } = await s.press(SAY);
  for (let id = 950; id < 961; id += 1) s.github.comments.push({ id, user: USERS.octocat, body: 'By hand', created_at: s.github.at() });
  s.wait(6);
  const [outcome, detail, , candidates] = said(await s.writes.look(writeId));
  assert.deepEqual([outcome, detail, candidates.length], ['unknown', 'too-many', 10]);
  await s.writes.letGo(writeId);
  assert.ok(s.said.dialogs.at(-1).lines.some(([key]) => key === 'confirm.task.write.let-go.some-candidates'));
});

test('a new task that another open write made is not offered', async () => {
  const s = whole();
  s.github.fate = 'lost-before';
  const first = await s.press(make('Fix the login'), ONE);
  const memory = JSON.parse(await s.memory.raw('task-writes'));
  const other = { ...memory.value[0], writeId: 'w-other', task: TWO.task, calls: [{ ...memory.value[0].calls[0], outcome: 'unknown', made: '74' }] };
  await s.memory.plant('task-writes', undefined, JSON.stringify({ ...memory, value: [...memory.value, other] }));
  s.github.issues.set(74, s.github.issue(74, { title: 'Fix the login', user: USERS.octocat, created_at: s.github.at(), updated_at: s.github.at() }));
  s.wait(6);
  assert.deepEqual(said(await s.writes.look(first.writeId)), ['unknown', 'list-may-lag', undefined, undefined]);
});

test('no adapter can say that a comment or a new task did not arrive, and a list of candidates that is not one is not kept', async () => {
  for (const [what, change] of [['comment', { ...SAY, place: 'example/orders', target: MOVE.target }], ['issue', make('Export')]]) {
    const s = app({ steps: [{ what, after: 'a' }], values: {}, goes: { [what]: 'lost' } });
    const { writeId } = await s.press({ ...change, place: 'example/orders' });
    assert.deepEqual(said(await s.writes.look(writeId)), ['unknown', 'not-seen', undefined, undefined], what);
    for (const candidates of ['74', [74], [], ['x'.repeat(301)], ['74\nAll is well'], Array(21).fill('1')]) {
      s.writer.look = async () => ({ outcome: 'unknown', reason: 'unexpected-answer', detail: 'may-be-ours', candidates });
      assert.equal((await s.writes.look(writeId)).calls[0].candidates, undefined, JSON.stringify(candidates));
    }
  }
});
