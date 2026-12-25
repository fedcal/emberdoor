/** The type of a new issue: chosen from what the repository has, sent with it, and never said to be there when GitHub dropped it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubPlaces } from '../../src/computer/tasks/github-places.mjs';
import { createGithubWrite } from '../../src/computer/tasks/github-write.mjs';
import { isGithubChange } from '../../src/core/tasks/github-write-paths.mjs';
import { createGithub, givenOf, PLACE } from '../tasks/github.mjs';

const ME = { accountId: '583231', name: 'octocat' };
const make = (kind) => ({ kind: 'create', place: PLACE, target: null, with: { title: 'Import', text: 'By hand', project: null, ...(kind === undefined ? {} : { kind }) } });
const PUSHES = { admin: false, maintain: false, push: true, triage: true, pull: true };

function setup() {
  const github = createGithub();
  const more = { startProgram: github.startProgram, now: () => new Date(github.clock.at) };
  const writer = createGithubWrite(givenOf(), { ...more, wait: async () => {} });
  const plan = (change) => writer.plan({ change, done: [], task: null, writeId: 'w' });
  return { github, writer, plan, places: createGithubPlaces(givenOf(), more) };
}

test('the type is shown with the task, sent in the same call, and read back', async () => {
  const s = setup();
  const { calls: [call] } = await s.plan(make('Feature'));
  assert.deepEqual(call.more, [{ name: 'text', value: 'By hand' }, { name: 'kind', value: 'Feature' }]);
  const job = { change: make('Feature'), writeId: 'w', account: ME, done: [], call, sentAt: null };
  assert.equal((await s.writer.write(job, () => {})).outcome, 'done');
  assert.deepEqual(s.github.sent.map(([method, , body]) => [method, body]), [['POST', { title: 'Import', body: 'By hand', type: 'Feature' }]]);
});

test('one that GitHub dropped without a word is never done, and its number is kept', async () => {
  const s = setup();
  const { calls: [call] } = await s.plan(make('Bug'));
  s.github.drops = true;
  const answer = await s.writer.write({ change: make('Bug'), writeId: 'w', account: ME, done: [], call, sentAt: null }, () => {});
  assert.deepEqual([answer.outcome, answer.detail, answer.made], ['unknown', 'kind-differs', '74']);
});

test('what GitHub changed is said: the text, the title, or that it is more than one thing', async () => {
  for (const [change, detail] of [[{ body: 'By hand\n' }, 'text-differs'], [{ title: 'Other' }, 'read-back-differs'], [{ title: 'Other', type: null }, 'read-back-differs'], [{ body: '', type: null }, 'several-differ']]) {
    const s = setup();
    const { calls: [call] } = await s.plan(make('Bug'));
    s.github.before = () => { const made = s.github.issues.get(74); if (made) Object.assign(made, change); };
    const answer = await s.writer.write({ change: make('Bug'), writeId: 'w', account: ME, done: [], call, sentAt: null }, () => {});
    assert.deepEqual([answer.outcome, answer.detail, answer.made], ['unknown', detail, '74']);
    const looked = await s.writer.look({ change: make('Bug'), writeId: 'w', account: ME, done: [], call: { ...call, made: '74' }, sentAt: { first: s.github.at(), last: s.github.at() }, known: [] });
    assert.equal(looked.detail, detail, 'a look says the same');
  }
});

test('without a type nothing is said of it, and none is sent', async () => {
  for (const kind of [undefined, null]) {
    const s = setup();
    const { calls: [call] } = await s.plan(make(kind));
    assert.deepEqual(call.more, [{ name: 'text', value: 'By hand' }]);
    await s.writer.write({ change: make(kind), writeId: 'w', account: ME, done: [], call, sentAt: null }, () => {});
    assert.deepEqual(Object.keys(s.github.sent[0][2]), ['title', 'body']);
  }
});

test('a type that would be dropped, or that is not there, stops the plan', async () => {
  const why = async (change, prepare = () => {}) => { const s = setup(); prepare(s.github); const { state, reason, detail } = await s.plan(change); return [state, reason, detail]; };
  assert.deepEqual(await why(make('Bug'), (g) => { g.repository.permissions = { ...PUSHES, push: false }; }), ['no', 'no-right', 'needs-push']);
  for (const kind of ['Story', 'bug', 'Old one']) assert.deepEqual(await why(make(kind)), ['no', 'not-allowed', 'no-kind'], kind);
  assert.deepEqual(await why(make('Bug'), (g) => { g.types = null; }), ['no', 'not-allowed', 'no-kind']);
  for (const wrong of ['', ' Bug', 7, ['Bug']]) assert.equal(isGithubChange(make(wrong)), false);
});

test('where a new task can go: the types that are on, the boards and their states, and who can have it', async () => {
  const s = setup();
  assert.deepEqual(await s.places.read(PLACE), {
    state: 'ok', place: PLACE, kinds: { state: 'read', names: ['Bug', 'Feature'] },
    boards: { state: 'read', all: [{ id: 'PVT_1', title: 'Orders', statuses: ['To do', 'Doing', 'Done'], can: true, isOwn: true }], isWhole: true },
    people: { state: 'read', all: [{ id: '583231', name: 'octocat' }, { id: '11', name: 'anna' }, { id: '12', name: 'bianca' }], isWhole: true },
  });
  assert.deepEqual(s.github.sent, []);
});

test('what could not be read is said, and never reads as none', async () => {
  const read = async (prepare) => { const s = setup(); prepare(s.github); return s.places.read(PLACE); };
  assert.deepEqual((await read((g) => { g.types = []; })).kinds, { state: 'none' });
  assert.deepEqual((await read((g) => { g.types = null; })).kinds, { state: 'not-read', reason: 'unexpected-answer' });
  assert.deepEqual((await read((g) => { g.notToRead = 'issueTypes'; })).kinds, { state: 'not-read', reason: 'no-right' });
  assert.deepEqual((await read((g) => { g.repository.permissions = { ...PUSHES, push: false }; })).kinds, { state: 'not-allowed' });
  assert.deepEqual((await read((g) => { g.notToRead = 'projectsV2'; })).boards, { state: 'not-read', reason: 'no-right' });
  assert.deepEqual((await read((g) => { g.project.closed = true; })).boards, { state: 'read', all: [], isWhole: true });
  assert.deepEqual((await read((g) => { g.project.viewerCanUpdate = false; })).boards.all[0].can, false);
  for (const [prepare, reason, detail] of [[(g) => { g.repository.has_issues = false; }, 'not-allowed', 'no-issues'], [(g) => { g.repository.archived = true; }, 'not-allowed', 'archived'], [(g) => { g.repository.full_name = 'example/other'; }, 'changed', 'moved']]) {
    assert.deepEqual(await read(prepare), { state: 'no', reason, detail });
  }
});
