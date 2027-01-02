// M153 · the check on a commit is green only for the change that was tested, and a task that was replaced has no green one.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { cleanTemps } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { at, sha } from './fixtures/history.mjs';
import { look, withChange } from './fixtures/newer-release.mjs';
import { beginningsOf } from './fixtures/beginnings.mjs';
import { RED, say, storyOn } from './fixtures/confirmed.mjs';

const OPEN = sha('new-open-head');
/** One more change of the task that is open, with no test at all. */
const withOpen = (facts, commit = OPEN) => ({ ...facts, changes: [...facts.changes, { at: at(500), ref: 'change/900', closed: null, merged: null, heads: [{ commit, at: at(500) }], bases: [{ tree: sha('t9'), at: at(500) }] }] });
/** One more commit on the branch of the change that was merged. */
const withCommit = (facts) => ({ ...facts, changes: facts.changes.map((c) => ({ ...c, heads: [...c.heads, { commit: OPEN, at: at(500) }] })) });
const taskIn = (report) => report.subjects.find((s) => s.kind === 'task');

let p;
let root;
let s;
let from;
before(async () => { p = await platform(); root = p.clone(); from = beginningsOf(p, root); });
after(async () => { await p.close(); cleanTemps(); });
/** Each test has the story to itself: it is copied back for it (fixtures/beginnings.mjs). */
const story = () => from.key('story', () => {
  say(p);
  const made = storyOn(p, 1);
  git(root, ['fetch', '-q', 'origin']);
  return made;
});
beforeEach(async () => { s = await story(); });
const ask = (facts = s.facts) => look(p, root, { task: s.id, facts });
const on = (commit) => p.state.checks[commit]?.conclusion ?? null;

/** How far the task came before somebody goes on working on it. */
const BEFORE = {
  merged: async () => {},
  in_release: async () => { await look(p, root, { ...s.first((f) => { for (const k of ['deployments', 'observations', 'tests', 'decisions']) f[k] = f[k].filter((x) => x.at <= at(105)); }) }); },
  delivered: async () => { await look(p, root, s.first()); },
};
for (const [state, arrive] of Object.entries(BEFORE)) {
  for (const [what, more] of Object.entries({ 'a new change that nobody tested': withOpen, 'a new commit on the change that was merged': withCommit })) {
    test(`${state}, then ${what}: pending there, and the tested commit keeps its success`, async () => {
      await arrive();
      const first = await ask();
      assert.deepEqual([first.exitCode, taskIn(first).state, on(s.commits.head)], [0, state, 'success'], JSON.stringify(first));
      const report = await ask(more(s.facts));
      assert.deepEqual([report.exitCode, taskIn(report).state, on(OPEN), on(s.commits.head)], [0, state, 'pending', 'success'], JSON.stringify([report, p.state.checks]));
      assert.match(p.state.checks[OPEN].summary, /not tested/);
    });
  }

  test(`${state}, and an earlier run had said success on a commit that nobody tested: it is taken away`, async () => {
    await arrive();
    p.state.checks[OPEN] = { conclusion: 'success', summary: 'delivered' };
    await ask(withOpen(s.facts));
    assert.equal(on(OPEN), 'pending');
  });
}

const replace = (e) => { e.meaning = 'replaced'; e.replacedBy = 'ORD-150'; };
/** A task with two merged changes, and somebody says that another task replaced it. */
async function replaced() {
  await look(p, root, s.first());
  await look(p, root, s.first(RED));
  p.state.checks = { [s.commits.head]: { conclusion: 'success', summary: 'mergeable' } };
  await look(p, root, s.newer(2, s.commits.second));
  say(p, s.entryFor(2, s.commits.second, [s.commits.rewritten, s.commits.second], replace));
  return withChange(s.facts, s.commits.second, 300);
}
const headOf = (change) => change.heads.at(-1).commit;

test('replaced, with two merged changes: every one of them is neutral', async () => {
  const facts = await replaced();
  const report = await ask(facts);
  assert.deepEqual([report.exitCode, taskIn(report).state], [0, 'replaced'], JSON.stringify(report));
  assert.deepEqual(facts.changes.map((c) => on(headOf(c))), ['neutral', 'neutral'], JSON.stringify(p.state.checks));
  assert.match(p.state.checks[s.commits.head].summary, /^replaced by ORD-150/);
  const posts = p.server.calls.length;
  await ask(facts);
  assert.ok(!p.server.calls.slice(posts).some((c) => c.method === 'POST'), 'a second look writes nothing');
});

test('replaced, and a commit that nobody tested is open: neutral satisfies a rule of the platform too, so it is pending', async () => {
  const facts = await replaced();
  await ask(facts);
  await ask(withOpen(facts));
  assert.deepEqual([on(OPEN), ...facts.changes.map((c) => on(headOf(c)))], ['pending', 'neutral', 'neutral'], JSON.stringify(p.state.checks));
});

test('replaced, and then the release is red: no change keeps its neutral', async () => {
  const facts = await replaced();
  await ask(facts);
  await look(p, root, s.newer(2, s.commits.second, RED));
  const report = await ask(facts);
  assert.equal(report.exitCode, 1, JSON.stringify(report));
  assert.deepEqual(facts.changes.map((c) => on(headOf(c))), ['failure', 'failure'], JSON.stringify(p.state.checks));
});
