/** A merge from the app: only the commit that was looked at, only into a branch that is allowed, sent once (T35). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMergeFiles } from '../../src/computer/tasks/merge-files.mjs';
import { createGithubMerge } from '../../src/computer/tasks/github-merge.mjs';
import { isMergeChange, targetsOf, whyNotChecks } from '../../src/core/tasks/merge.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { givenOf } from '../tasks/github.mjs';
import { createMergeGithub, HEAD, MERGE, NEW_HEAD, TASK } from '../tasks/merge-github.mjs';

function setup({ press = () => true } = {}) {
  const github = createMergeGithub();
  const now = () => new Date('2026-12-25T10:00:00Z');
  const githubMerge = createGithubMerge(givenOf(), { startProgram: github.startProgram, now, wait: async () => {} });
  const dataStore = createMemoryStore().store;
  const writes = createWrites({ dataStore, askToConfirm: async (said) => press(said, github), tasks: { history: createHistory({ dataStore, now }), store: {} }, now, githubMerge });
  const prepare = (change = MERGE) => writes.prepare(change, { task: TASK });
  return { github, writes, prepare };
}
const refusal = async (s, change) => { const { state, reason, detail } = await s.prepare(change); return [state, reason, detail]; };

test('the merge of the interface is one call, which says the commit and both branches', async () => {
  const s = setup();
  const { state, preview } = await s.prepare();
  assert.equal(state, 'ready');
  assert.deepEqual(preview.calls, [{ what: 'merge', before: 'open', after: 'merged', more: [{ name: 'commit', value: HEAD }, { name: 'base', value: 'develop' }, { name: 'source', value: '70-export' }, { name: 'way', value: 'merge' }] }]);
  assert.deepEqual(s.github.sent, []);
});

test('after the yes the exact commit is sent once, and it is done when it was read back', async () => {
  const s = setup();
  const result = await s.writes.send((await s.prepare()).preview.id);
  assert.equal(result.outcome, 'done');
  assert.deepEqual(s.github.sent, [['PUT', { sha: HEAD, merge_method: 'merge' }]]);
});

test('a commit that arrives while the dialog is there stops it, and nothing is sent', async () => {
  const s = setup({ press: (_, github) => { github.pull = { ...github.pull, head: { ...github.pull.head, sha: NEW_HEAD } }; return true; } });
  const result = await s.writes.send((await s.prepare()).preview.id);
  assert.deepEqual([result.outcome, result.calls[0].outcome, result.calls[0].reason, result.calls[0].detail], ['refused', 'not-sent', 'changed', 'moved-head']);
  assert.deepEqual(s.github.sent, []);
});

test('a commit that arrives between the dialog and the request is refused by the platform itself', async () => {
  const s = setup();
  const { preview } = await s.prepare();
  let pulls = 0;
  // The second reading of the pull request after the yes is the last one before the request.
  s.github.onRead = (path) => { if (path.endsWith('/pulls/118') && (pulls += 1) === 2) queueMicrotask(() => { s.github.pull = { ...s.github.pull, head: { ...s.github.pull.head, sha: NEW_HEAD } }; }); };
  const result = await s.writes.send(preview.id);
  assert.deepEqual([result.outcome, result.calls[0].detail, s.github.sent.length, s.github.pull.merged], ['refused', 'platform-refused', 1, false]);
});

test('what may not be merged is refused before anybody is asked, each thing with its word', async () => {
  const pull = (more) => (g) => { g.pull = { ...g.pull, ...more }; };
  const cases = [
    [(g) => { g.runs = [{ status: 'completed', conclusion: 'failure' }]; }, 'not-allowed', 'checks-red'],
    [(g) => { g.runs = [{ status: 'in_progress', conclusion: null }]; }, 'not-allowed', 'checks-not-known'],
    [(g) => { g.runs = []; }, 'not-allowed', 'no-checks'],
    [(g) => { g.statuses = [{ state: 'pending' }]; }, 'not-allowed', 'checks-not-known'],
    [pull({ mergeable: false, mergeable_state: 'dirty' }), 'not-allowed', 'merge-conflict'],
    [pull({ mergeable: null, mergeable_state: 'unknown' }), 'not-allowed', 'not-computed'],
    [pull({ mergeable_state: 'behind' }), 'not-allowed', 'behind-base'],
    [pull({ mergeable_state: 'blocked' }), 'not-allowed', 'rules-not-met'],
    [pull({ mergeable_state: 'a-new-word' }), 'not-allowed', 'not-computed'],
    [pull({ draft: true }), 'not-allowed', 'pull-draft'],
    [pull({ state: 'closed' }), 'changed', 'pull-closed'],
    [pull({ base: { ref: 'main' } }), 'changed', 'other-branch'],
    [pull({ head: { ref: '70-export', sha: HEAD, repo: { full_name: 'somebody/orders' } } }), 'changed', 'other-branch'],
    [(g) => { g.delivery = null; }, 'not-allowed', 'no-merge-list'],
    [(g) => { g.delivery = { branches: { mergeInto: ['next'] } }; }, 'not-allowed', 'not-a-merge-branch'],
    [(g) => { g.repository = { ...g.repository, permissions: { triage: true } }; }, 'no-right', 'needs-push'],
    [(g) => { g.repository = { ...g.repository, allow_merge_commit: false }; }, 'not-allowed', 'no-merge-way'],
  ];
  for (const [arrange, reason, detail] of cases) {
    const s = setup();
    arrange(s.github);
    assert.deepEqual(await refusal(s), ['no', reason, detail], detail);
    assert.deepEqual(s.github.sent, []);
  }
});

test('the main branch is never merged into, also when the file of the project lists it', async () => {
  const s = setup();
  s.github.pull = { ...s.github.pull, base: { ref: 'main' } };
  assert.deepEqual(await refusal(s, { ...MERGE, with: { ...MERGE.with, base: 'main' } }), ['no', 'not-allowed', 'into-default-branch']);
});

test('a branch that is not of the task is not merged', async () => {
  const s = setup();
  s.github.pull = { ...s.github.pull, head: { ...s.github.pull.head, ref: '71-other' } };
  assert.deepEqual(await refusal(s, { ...MERGE, with: { ...MERGE.with, source: '71-other' } }), ['no', 'not-allowed', 'not-of-the-task']);
});

test('a request with no answer is unknown, holds both branches, is not sent again, and a look reads what happened', async () => {
  const s = setup();
  s.github.goes = 'lost';
  const { writeId, outcome } = await s.writes.send((await s.prepare()).preview.id);
  assert.equal(outcome, 'unknown');
  const again = await s.writes.prepare({ ...MERGE, target: 'pull/119' }, { task: `${TASK}0` });
  assert.deepEqual([again.state, again.detail], ['no', 'one-is-unknown']);
  s.github.goes = 'done';
  const found = await s.writes.look(writeId);
  assert.equal(found.outcome, 'done');
  assert.equal(s.github.sent.length, 1);
});

test('the files that both branches changed are named from a real clone, and an unknown commit gives no list', async () => {
  const repo = await repository();
  try {
    await repo.commit('main', { 'a.txt': 'one', 'b.txt': 'one', 'c.txt': 'one' });
    const base = await repo.commit('develop', { 'a.txt': 'two', 'b.txt': 'two' });
    const head = await repo.commit('70', { 'a.txt': 'three', 'c.txt': 'three' });
    const files = createMergeFiles(repo.given);
    assert.deepEqual(await files(repo.folder, base, head), ['a.txt']);
    assert.equal(await files(repo.folder, base, 'e'.repeat(40)), null);
  } finally { await repo.done(); }
});

test('the change has a closed form, and the list of branches can only narrow', () => {
  assert.ok(isMergeChange(MERGE));
  for (const wrong of [{ target: '118' }, { kind: 'move-main' }, { with: { ...MERGE.with, head: 'abc' } }, { with: { ...MERGE.with, method: 'force' } }, { with: { ...MERGE.with, admin: true } }]) assert.ok(!isMergeChange({ ...MERGE, ...wrong }), JSON.stringify(wrong));
  const text = JSON.stringify({ branches: { development: 'develop', mergeInto: ['next', 'develop', 'main'] } });
  assert.deepEqual(targetsOf(text, 'main'), { state: 'read', branches: ['develop', 'next'] });
  assert.equal(targetsOf(null, 'main').state, 'absent');
  assert.equal(targetsOf('{', 'main').state, 'unreadable');
  assert.equal(targetsOf('{"branches":{"mergeInto":["--force"]}}', 'main').state, 'unreadable');
  assert.equal(whyNotChecks({ state: 'unreadable', failed: 0, running: 0, unclear: 0, passed: 0 }), 'checks-not-known');
});
