/** The branch of the delivery record: one kind of write may go there, one new file with an answer of a trial, and nothing else. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGithubWrite } from '../../src/computer/tasks/github-write.mjs';
import { RECORD_BRANCH } from '../../src/core/tasks/github-write-paths.mjs';
import { createGithub, givenOf, PLACE, sha, TASK } from '../tasks/github.mjs';

const ADDED = { status: 'A', mode: '100644', path: 'decisions/r-7/1.json' };
function setup(changes = [ADDED]) {
  const github = createGithub();
  github.branches.set(RECORD_BRANCH, sha('1'));
  const git = { between: async () => ({ ok: true, commits: 1, authors: 'x', message: 'Answer', difference: '+{}', changes }) };
  const writer = createGithubWrite(givenOf(), { startProgram: github.startProgram, git, now: () => new Date(github.clock.at) });
  const plan = (change, task = TASK) => writer.plan({ change: { place: PLACE, because: '', ...change }, writeId: 'w-0123456789abcdef', task, done: [] });
  return { github, plan, why: async (...given) => { const { state, detail } = await plan(...given); return detail ?? state; } };
}
const ANSWER = { kind: 'commit', target: RECORD_BRANCH, with: { commit: sha('2'), expected: sha('1'), base: null } };

test('it is the branch of the record that the delivery plugin writes', () => {
  const [, name] = /RECORD_BRANCH = '([^']+)'/.exec(readFileSync(new URL('../../../plugins/emberdoor-delivery/lib/record-git.mjs', import.meta.url), 'utf8'));
  assert.equal(RECORD_BRANCH, name);
});

test('a commit with one new answer goes there, for a task, after the last one of the record', async () => {
  const s = setup();
  assert.equal(await s.why(ANSWER), 'ready');
  assert.equal(await s.why(ANSWER, null), 'not-of-the-task', 'never without the task it is for');
  assert.equal(await s.why({ ...ANSWER, with: { ...ANSWER.with, expected: sha('9') } }), 'changed-by-another');
  s.github.branches.delete(RECORD_BRANCH);
  assert.equal(await s.why({ ...ANSWER, with: { commit: sha('2'), expected: null, base: sha('a') } }), 'no-record', 'the app never begins a record');
  s.github.branches.set(RECORD_BRANCH, sha('1'));
  s.github.repository.permissions.push = false;
  assert.equal(await s.why(ANSWER), 'needs-push');
  s.github.repository.permissions.push = true;
  s.github.repository.default_branch = RECORD_BRANCH;
  assert.equal(await s.why(ANSWER), 'default-branch');
});

test('no other kind goes there, and no name that is only like it', async () => {
  const s = setup();
  assert.equal(await s.why({ kind: 'branch', target: RECORD_BRANCH, with: { commit: sha('a') } }), 'not-of-the-task');
  for (const target of ['emberdoor/delivery/x', 'Emberdoor/delivery', 'emberdoor/delivery-2', 'emberdoor', 'delivery', 'foundry/delivery']) assert.equal(await s.why({ ...ANSWER, target }), 'not-of-the-task', target);
});

test('what is no new answer does not go there', async () => {
  const wrong = [[], [ADDED, { ...ADDED, path: 'decisions/r-7/2.json' }], [{ ...ADDED, status: 'M' }], [{ ...ADDED, status: 'D' }], [{ ...ADDED, mode: '120000' }], [{ ...ADDED, mode: '100755' }],
    ...['releases/r-7/3.json', 'tasks/70/1.json', 'decisions/1.json', 'decisions/r-7/x/1.json', 'decisions/r-7/01.json', 'decisions/r-7/x.json', 'decisions/../1.json', 'x/decisions/r-7/1.json', 'decisions/r-7/1.json\n'].map((path) => [{ ...ADDED, path }])];
  for (const changes of wrong) assert.equal(await setup(changes).why(ANSWER), 'not-an-answer', JSON.stringify(changes));
});
