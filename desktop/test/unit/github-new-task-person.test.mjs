/** Who has a new issue: one of those that GitHub lets have it, or nobody. And whose boards are offered first. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubPlaces } from '../../src/computer/tasks/github-places.mjs';
import { createGithubWrite } from '../../src/computer/tasks/github-write.mjs';
import { isGithubChange } from '../../src/core/tasks/github-write-paths.mjs';
import { createGithub, givenOf, PLACE, USERS } from '../tasks/github.mjs';

const ME = { accountId: '583231', name: 'octocat' };
const ANNA = String(USERS.anna.id);
const make = (assignee, more = {}) => ({ kind: 'create', place: PLACE, target: null, with: { title: 'Import', text: 'By hand', project: null, ...(assignee === undefined ? {} : { assignee }), ...more } });
const READS = { admin: false, maintain: false, push: false, triage: true, pull: true };

function setup(prepare = () => {}) {
  const github = createGithub();
  prepare(github);
  const more = { startProgram: github.startProgram, now: () => new Date(github.clock.at) };
  const writer = createGithubWrite(givenOf(), { ...more, wait: async () => {} });
  const plan = (change) => writer.plan({ change, done: [], task: null, writeId: 'w' });
  async function send(change) {
    const { calls: [call] } = await plan(change);
    return writer.write({ change, writeId: 'w', account: ME, done: [], call, sentAt: null }, () => {});
  }
  return { github, plan, send, read: () => createGithubPlaces(givenOf(), more).read(PLACE) };
}

test('the person is shown by name, sent in the same call as the task, and read back', async () => {
  const s = setup();
  const { calls } = await s.plan(make(ANNA, { kind: 'Bug' }));
  assert.deepEqual(calls.map(({ what }) => what), ['issue']);
  assert.deepEqual(calls[0].more, [{ name: 'text', value: 'By hand' }, { name: 'kind', value: 'Bug' }, { name: 'assignee', value: 'anna' }]);
  assert.equal((await s.send(make(ANNA))).outcome, 'done');
  assert.deepEqual(s.github.sent.map(([, , body]) => body), [{ title: 'Import', body: 'By hand', assignees: ['anna'] }]);
});

test('nobody is an answer: nothing is said of it, and none is sent', async () => {
  for (const nobody of [undefined, null]) {
    const s = setup();
    assert.deepEqual((await s.plan(make(nobody))).calls[0].more, [{ name: 'text', value: 'By hand' }]);
    assert.equal((await s.send(make(nobody))).outcome, 'done');
    assert.deepEqual(Object.keys(s.github.sent[0][2]), ['title', 'body']);
  }
});

test('one that GitHub dropped without a word is never done, and its number is kept', async () => {
  const s = setup((github) => { github.drops = true; });
  const answer = await s.send(make(ANNA));
  assert.deepEqual([answer.outcome, answer.detail, answer.made], ['unknown', 'read-back-differs', '74']);
});

test('a person who cannot have it, or a right that is missing, stops it before anybody is asked', async () => {
  const why = async (assignee, prepare) => { const s = setup(prepare); const { state, reason, detail } = await s.plan(make(assignee)); return [state, reason, detail, s.github.sent.length]; };
  assert.deepEqual(await why(String(USERS.guest.id)), ['no', 'not-allowed', 'cannot-be-assigned', 0]);
  assert.deepEqual(await why(ANNA, ({ repository }) => { repository.permissions = READS; }), ['no', 'no-right', 'needs-push', 0]);
  for (const wrong of ['', 'anna', 11, [ANNA], '0']) assert.equal(isGithubChange(make(wrong)), false, String(wrong));
});

test('the page is told who can have a task, and what could not be read never reads as nobody', async () => {
  const people = async (prepare) => (await setup(prepare).read()).people;
  assert.deepEqual(await people(), { state: 'read', all: [{ id: '583231', name: 'octocat' }, { id: '11', name: 'anna' }, { id: '12', name: 'bianca' }], isWhole: true });
  assert.deepEqual(await people(({ repository }) => { repository.permissions = READS; }), { state: 'not-allowed' });
  assert.deepEqual(await people((github) => { github.people = []; }), { state: 'none' });
  assert.deepEqual(await people((github) => { github.people = null; }), { state: 'not-read', reason: 'unexpected-answer' });
  const many = await people((github) => { github.people = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, login: `p${i}` })); });
  assert.deepEqual([many.all.length, many.isWhole], [100, false]);
});

test('the boards of this repository come first, then the others of its owner, and none is there twice', async () => {
  const board = (id, more = {}) => ({ id, title: id, closed: false, viewerCanUpdate: true, field: null, ...more });
  const boards = async (own, all) => (await setup((github) => { github.boards = { own, all }; }).read()).boards;
  const { all, isWhole } = await boards([board('C'), board('X', { closed: true })], [board('A'), board('B'), board('C'), board('X', { closed: true })]);
  assert.deepEqual([all.map(({ id, isOwn }) => [id, isOwn]), isWhole], [[['C', true], ['A', false], ['B', false]], true]);
  assert.deepEqual((await boards([], [board('A')])).all.map(({ id, isOwn }) => [id, isOwn]), [['A', false]]);
  assert.deepEqual(await boards(null, [board('A')]), { state: 'not-read', reason: 'unexpected-answer' });
});
