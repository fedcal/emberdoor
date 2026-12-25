// M153 · another task wrote on the same lines, so git cannot say whether the newer release holds the change. A person
// can, in the delivery file: what counts, what does not, and when it stops to count. A table, with real commits.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { renderReconcile, renderStatus } from '../lib/render.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { why } from '../lib/why.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { person, sha } from './fixtures/history.mjs';
import { look, withChange } from './fixtures/newer-release.mjs';
import { APPROVER, RED, inProduction, say, sayElsewhere, storyOn } from './fixtures/confirmed.mjs';

const REPLACED = (e) => { e.meaning = 'replaced'; e.replacedBy = 'ORD-150'; };
const taskIn = (report) => report.subjects.find((s) => s.kind === 'task');

let p;
let root;
let n = 0;
before(async () => { p = await platform(); root = p.clone(); });
after(async () => { await p.close(); cleanTemps(); });

/** A task of its own, with its commits in the clone. */
function newStory() {
  p.state.checks = {};
  say(p);
  const s = storyOn(p, n += 1);
  git(root, ['fetch', '-q', 'origin']);
  return s;
}

/** The first release went wrong, and the newer one is good and holds what another task wrote on the lines. */
async function begin({ commit = 'rewritten', edit, lostFirst = false } = {}) {
  const s = newStory();
  await look(p, root, s.first());
  await look(p, root, s.first(lostFirst ? (f) => { f.tests.push(inProduction(200)); } : RED));
  if (lostFirst) await look(p, root, s.first());
  await look(p, root, s.newer(2, s.commits[commit]));
  if (edit) await look(p, root, s.newer(2, s.commits[commit], edit));
  return s;
}
const ask = (s, facts = s.facts) => look(p, root, { task: s.id, facts });
const checks = () => [...new Set(Object.values(p.state.checks).map((c) => c.conclusion))];
/** Two looks that say the same, and the second one adds nothing. */
async function twice(s, facts) {
  const one = await ask(s, facts);
  const two = await ask(s, facts);
  assert.deepEqual([two.exitCode, taskIn(two).state, taskIn(two).added], [one.exitCode, taskIn(one).state, []], JSON.stringify(two));
  return one;
}

const only = (s) => [s.entry()];
/** What is said, on what release, and the answer: the exit code, and the state of the task. */
const TABLE = {
  'nobody said anything': { say: () => [], exit: 2 },
  'the behaviour is still there': { say: only, exit: 0, state: 'delivered' },
  'the task was replaced on purpose': { say: (s) => [s.entry(REPLACED)], exit: 0, state: 'replaced' },
  'it is about another task': { say: (s) => [s.entry((e) => { e.task = 'ORD-1'; })], exit: 2 },
  'it names another release': { say: (s) => [s.entry((e) => { e.release.id = 'r-1'; })], exit: 2 },
  'it names another commit of the release': { say: (s) => [s.entry((e) => { e.release.commit = s.commits.aside; })], exit: 2, lapsed: /another commit of release/ },
  'it names another later commit': { say: (s) => [s.entry((e) => { e.laterCommits = [s.commits.aside]; })], exit: 2, lapsed: /other later commits/ },
  'it names one later commit too many': { say: (s) => [s.entry((e) => { e.laterCommits.push(s.commits.aside); })], exit: 2, lapsed: /other later commits/ },
  'it leaves one later commit out': { commit: 'again', say: (s) => [s.entryFor(2, s.commits.again, [s.commits.again])], exit: 2, lapsed: /other later commits/ },
  'it names both later commits, in any order': { commit: 'again', say: (s) => [s.entryFor(2, s.commits.again, [s.commits.again, s.commits.rewritten])], exit: 0, state: 'delivered' },
  'the account is not one of the approvers': { say: (s) => [s.entry((e) => { e.by = person('7777'); })], exit: 2, lapsed: /github 7777 is not among the approvers/ },
  'the merge is not in the release': { commit: 'other', say: (s) => [s.entryFor(2, s.commits.other, [s.commits.rewritten])], exit: 1 },
  'the whole change was taken back': { commit: 'back', say: (s) => [s.entryFor(2, s.commits.back, [s.commits.rewritten, s.commits.back])], exit: 1 },
  'the release failed': { edit: RED, say: only, exit: 1 },
  'the release skipped a test': { edit: (f) => { f.tests.push(inProduction(200, { skipped: 1 })); }, say: only, exit: 2 },
  'the release ran no test': { edit: (f) => { f.tests.push(inProduction(200, { ran: 0 })); }, say: only, exit: 2 },
  'the first release lost a result': { say: only, exit: 0, state: 'delivered', lostFirst: true },
};

describe('what a person says about a release that git cannot judge', () => {
  for (const [title, row] of Object.entries(TABLE)) {
    test(title, async () => {
      const s = await begin(row);
      if (row.lostFirst) assert.equal((await look(p, root, { release: s.r(1) })).exitCode, 2, 'the row has nothing to answer otherwise');
      say(p, ...row.say(s));
      const report = await twice(s);
      const task = taskIn(report);
      const said = JSON.stringify([report, p.state.checks]);
      assert.deepEqual([report.exitCode, task.state], [row.exit, row.state ?? 'in_release'], said);
      assert.deepEqual(checks(), [['success', 'failure', 'pending'][row.exit]], said);
      assert.equal(task.confirmed !== null, row.exit === 0, said);
      if (row.lapsed) assert.match(renderReconcile(report), row.lapsed);
      assert.equal(verifyLedger(p.ctx(root)).verdict, 'intact');
    });
  }

  test('a file that names no approver for production lets anybody confirm, as it does for a stated approval', async () => {
    const s = await begin();
    const { approvers } = JSON.parse(git(p.remote, ['show', 'main:.emberdoor/delivery.json']));
    p.changeTenant((t) => { delete t.approvers.production; t.confirmations = [s.entry((e) => { e.by = person('7777'); })]; });
    try { assert.equal((await ask(s)).exitCode, 0); } finally { p.changeTenant((t) => { t.approvers = approvers; }); }
  });

  test('on a branch that nobody merged, and in the files of the clone, it counts for nothing', async () => {
    const s = await begin();
    const own = p.clone();
    sayElsewhere(p, own, s.entry(), (text) => fs.writeFileSync(path.join(own, '.emberdoor', 'delivery.json'), text));
    const report = await look(p, own, { task: s.id, facts: s.facts });
    assert.deepEqual([report.exitCode, taskIn(report).confirmed], [2, null], JSON.stringify(report));
  });

  test('a clone without the commits cannot tell, whatever a person said', async () => {
    const s = await begin();
    say(p, s.entry());
    const narrow = path.join(tempDir(), 'clone');
    git(path.dirname(narrow), ['clone', '-q', '--single-branch', '-b', 'main', pathToFileURL(p.remote).href, narrow]);
    const report = await look(p, narrow, { task: s.id, facts: s.facts });
    assert.deepEqual([report.exitCode, taskIn(report).confirmed, taskIn(report).unproven.canConfirm], [2, null, null], JSON.stringify(report));
  });
});

describe('the words', () => {
  test('before: one cause, the file and the lines, the later commit and whose it is, the release, and what to write', async () => {
    const s = await begin();
    // The other task is in the record, with the commit that its change made.
    const other = `ORD-${8500 + n}`;
    const theirs = structuredClone(s.facts);
    theirs.id = other;
    Object.assign(theirs.changes[0], { ref: 'change/777', merged: { ...theirs.changes[0].merged, commit: s.commits.rewritten } });
    await look(p, root, { task: other, facts: theirs });
    const report = await ask(s);
    const { rewritten } = s.commits;
    assert.deepEqual(taskIn(report).unproven, {
      release: s.r(2), commit: rewritten, lapsed: null,
      changes: [{ change: 'change/318', cause: 'lines', places: [{ file: 'order.txt', lines: { from: 5, to: 5 }, is: 'rewritten', commits: [rewritten] }] }],
      laterCommits: [{ commit: rewritten, task: other, change: 'change/777' }],
      canConfirm: { task: s.id, release: { id: s.r(2), commit: rewritten }, laterCommits: [rewritten] }, blocked: null,
    }, JSON.stringify(taskIn(report)));
    const text = renderReconcile(report);
    assert.match(text, new RegExp(`release ${s.r(2)} \\(commit ${rewritten.slice(0, 12)}\\) is live since .*cannot be told whether it still holds change/318`));
    assert.match(text, new RegExp(`order\\.txt, line 5: written again by commit ${rewritten.slice(0, 12)} \\(change/777 of ${other}\\)`));
    assert.match(text, /a person .*can settle it.*\.emberdoor\/delivery\.json.*tenant\.v2.*confirmations/);
    assert.ok(text.includes(JSON.stringify(taskIn(report).unproven.canConfirm).slice(1, -1)), text);
    assert.doesNotMatch(text, /a part is gone|has not the whole history|Look at the release/, 'one cause, and not a list of them');
    assert.match(renderStatus(status(p.ctx(root), { key: s.id })), /live.*not delivered.*reconcile --task/);
  });

  test('a later commit that the record does not know is named by its id alone', async () => {
    const s = await begin();
    const report = await ask(s);
    assert.deepEqual(taskIn(report).unproven.laterCommits, [{ commit: s.commits.rewritten, task: null, change: null }]);
    assert.match(renderReconcile(report), new RegExp(`written again by commit ${s.commits.rewritten.slice(0, 12)}(?! \\()`));
  });

  test('nobody is asked to confirm what a confirmation does not cover', async () => {
    const s = await begin({ edit: RED });
    const red = await ask(s);
    assert.deepEqual([taskIn(red).unproven.blocked, taskIn(red).unproven.canConfirm], ['results', null], JSON.stringify(red));
    assert.match(renderReconcile(red), /a result stands against that release/);
    assert.doesNotMatch(renderReconcile(red), /can settle it/);
  });

  test('after: never plain delivered, in the text, the JSON, the check and the record', async () => {
    const s = await begin();
    say(p, s.entry());
    const report = await ask(s);
    const { reason, at, by } = s.entry();
    assert.deepEqual(taskIn(report).confirmed, { release: s.r(2), commit: s.commits.rewritten, meaning: 'still-there', replacedBy: null, by, at, reason });
    assert.match(renderReconcile(report), new RegExp(`task ${s.id}: delivered, confirmed by github 1002 `));
    assert.match(renderReconcile(report), new RegExp(`said on ${at}.*not verified.*${reason}`));
    assert.match(Object.values(p.state.checks)[0].summary, /^delivered, confirmed by github 1002$/);
    const again = await ask(s);
    assert.match(renderReconcile(again), /: delivered, confirmed by github 1002 /);
    const shown = status(p.ctx(root), { key: s.id });
    assert.deepEqual([shown.tasks[0].state, shown.tasks[0].confirmed.by, shown.tasks[0].confirmed.meaning], ['delivered', APPROVER, 'still-there']);
    assert.match(renderStatus(shown), /delivered, confirmed by github 1002/);
    const fact = why(p.ctx(root), { key: s.id }).subjects[0].facts.find((f) => f.fact === 'confirmation');
    assert.deepEqual([fact.status, fact.heldBy, fact.detail.enforcement, fact.detail.account], ['recorded', 'record-only', 'stated', APPROVER]);
    const steps = Object.entries(p.record()).filter(([f]) => f.startsWith(`tasks/${s.id}/`));
    assert.ok(steps.length > 5 && !steps.some(([, text]) => text.includes(reason)), 'the record holds no free text');
  });

  test('replaced: a state of its own, with the task that replaced it', async () => {
    const s = await begin();
    say(p, s.entry(REPLACED));
    const report = await ask(s);
    assert.equal(taskIn(report).waitsFor, null, 'it is an end');
    for (const text of [renderReconcile(report), renderStatus(status(p.ctx(root), { key: s.id }))]) {
      assert.match(text, /replaced by ORD-150, confirmed by github 1002/);
      assert.doesNotMatch(text, /delivered/);
    }
    assert.match(Object.values(p.state.checks)[0].summary, /^replaced by ORD-150, confirmed by github 1002$/);
  });
});

describe('how long it counts', () => {
  test('once a step names it, the words may leave the file or change there', async () => {
    const s = await begin();
    say(p, s.entry());
    assert.equal((await ask(s)).exitCode, 0);
    for (const entries of [[], [s.entry(REPLACED)], [s.entry((e) => { e.by = person('7777'); })]]) {
      say(p, ...entries);
      const report = await ask(s);
      const { state, added, confirmed } = taskIn(report);
      assert.deepEqual([report.exitCode, state, added, confirmed.meaning, confirmed.by], [0, 'delivered', [], 'still-there', APPROVER], JSON.stringify(report));
    }
  });

  for (const recorded of [false, true]) {
    const when = recorded ? 'after the step was recorded' : 'before anybody looked';
    test(`${when}: a later release with one more commit on the lines takes it away, and can be confirmed on its own`, async () => {
      const s = await begin();
      say(p, s.entry());
      if (recorded) assert.equal((await ask(s)).exitCode, 0);
      await look(p, root, s.newer(3, s.commits.again));
      const report = await twice(s);
      const task = taskIn(report);
      assert.deepEqual([report.exitCode, task.state, task.confirmed, checks()], [2, recorded ? 'delivered' : 'in_release', null, ['pending']], JSON.stringify(report));
      assert.deepEqual([task.unproven.release, task.unproven.canConfirm.laterCommits.length], [s.r(3), 2], JSON.stringify(task));
      say(p, s.entry(), s.entryFor(3, s.commits.again, [s.commits.rewritten, s.commits.again]));
      const settled = await twice(s);
      assert.deepEqual([settled.exitCode, taskIn(settled).state, taskIn(settled).confirmed.release], [0, 'delivered', s.r(3)], JSON.stringify(settled));
    });

    test(`${when}: a later release that took the change back takes it away too`, async () => {
      const s = await begin();
      say(p, s.entry());
      if (recorded) assert.equal((await ask(s)).exitCode, 0);
      await look(p, root, s.newer(3, s.commits.back));
      const report = await ask(s);
      assert.deepEqual([report.exitCode, taskIn(report).confirmed, taskIn(report).unproven.canConfirm], [2, null, null], JSON.stringify(report));
      assert.match(renderReconcile(report), new RegExp(`does not count any more: release ${s.r(3)}`));
    });

    test(`${when}: a later release without another commit on the lines leaves it as it is`, async () => {
      const s = await begin();
      say(p, s.entry());
      if (recorded) assert.equal((await ask(s)).exitCode, 0);
      await look(p, root, s.newer(3, s.commits.aside));
      const report = await twice(s);
      assert.deepEqual([report.exitCode, taskIn(report).confirmed.release], [0, s.r(2)], JSON.stringify(report));
    });

    test(`${when}: a red run of that release is not covered`, async () => {
      const s = await begin();
      say(p, s.entry());
      if (recorded) assert.equal((await ask(s)).exitCode, 0);
      await look(p, root, s.newer(2, s.commits.rewritten, RED));
      const report = await twice(s);
      assert.deepEqual([report.exitCode, checks(), taskIn(report).confirmed], [1, ['failure'], null], JSON.stringify(report));
    });

    test(`${when}: a change of the task that is merged later is not covered`, async () => {
      const s = await begin();
      say(p, s.entry());
      if (recorded) assert.equal((await ask(s)).exitCode, 0);
      const report = await twice(s, withChange(s.facts, s.commits.second, 390));
      assert.equal(report.exitCode, 1, JSON.stringify(report));
      assert.deepEqual([taskIn(report).confirmed, taskIn(report).missing.map((m) => m.change)], [null, ['change/400']]);
    });
  }

  for (const [title, edit, words] of [['the behaviour is still there', () => {}, /: delivered, confirmed by github 1002/], ['it was replaced', REPLACED, /: delivered, then replaced by ORD-150, confirmed by github 1002/]]) {
    test(`a task that the first release had delivered before it went wrong keeps its step, and the words are there: ${title}`, async () => {
      const s = newStory();
      await look(p, root, s.first());
      assert.equal((await ask(s)).exitCode, 0);
      await look(p, root, s.first(RED));
      await look(p, root, s.newer(2, s.commits.rewritten));
      assert.equal((await ask(s)).exitCode, 2);
      say(p, s.entry(edit));
      const report = await twice(s);
      assert.deepEqual([report.exitCode, taskIn(report).state, taskIn(report).cause.ref, taskIn(report).added, checks()], [0, 'delivered', `release/${s.r(1)}`, [], ['success']], JSON.stringify(report));
      assert.match(renderReconcile(report), words);
      assert.match(Object.values(p.state.checks)[0].summary, /confirmed by github 1002/);
    });
  }
});

test('nothing went wrong, the task has a second change, and another task wrote on a line of the first in between', async () => {
  const s = newStory();
  const { rewritten, second } = s.commits;
  await look(p, root, s.first());
  const facts = withChange(s.facts, second, 300);
  assert.equal((await ask(s, facts)).exitCode, 0, 'it waits for its next release');
  await look(p, root, s.newer(2, second));
  const report = await twice(s, facts);
  const { state, unproven } = taskIn(report);
  assert.deepEqual([report.exitCode, state, unproven.changes.map((c) => c.change)], [2, 'in_release', ['change/318']], JSON.stringify(report));
  // The task's own change is one of the later commits as well, and is named as its own.
  assert.deepEqual(unproven.laterCommits, [{ commit: rewritten, task: null, change: null }, { commit: second, task: s.id, change: 'change/400' }]);
  assert.match(renderReconcile(report), new RegExp(`order\\.txt, line 5: written again by commits ${rewritten.slice(0, 12)} and ${second.slice(0, 12)} \\(change/400 of this task\\)`));
  say(p, s.entryFor(2, second, unproven.canConfirm.laterCommits));
  const done = await twice(s, facts);
  assert.deepEqual([done.exitCode, taskIn(done).state, taskIn(done).confirmed.by], [0, 'delivered', APPROVER], JSON.stringify(done));
});

// The last one: a live release with a commit that no clone has stands in the way of every other story after it.
test('a later live release with a commit that this clone has not takes the words away, and nobody is asked for others', async () => {
  const s = await begin();
  say(p, s.entry());
  assert.equal((await ask(s)).exitCode, 0);
  await look(p, root, s.newer(3, sha('nowhere')));
  const report = await twice(s);
  const { unproven, confirmed } = taskIn(report);
  assert.deepEqual([report.exitCode, confirmed, unproven.release, unproven.canConfirm, checks()], [2, null, s.r(3), null, ['pending']], JSON.stringify(report));
  assert.match(renderReconcile(report), /this clone cannot show it/);
  assert.doesNotMatch(renderReconcile(report), /can settle it/);
});
