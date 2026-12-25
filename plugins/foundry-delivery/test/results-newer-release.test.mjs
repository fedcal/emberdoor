// M153 · a newer release delivered a task after the first one went wrong in production: what happens next.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { reconcile } from '../lib/reconcile.mjs';
import { renderReconcile, renderStatus } from '../lib/render.mjs';
import { status } from '../lib/status.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { at, releaseFacts, sha } from './fixtures/history.mjs';
import { resultOf } from './fixtures/results-table.mjs';
import { SECOND, look, newerFacts, secondChangeIn, sourceClone, sourceIn, taskOf, withChange, withLines } from './fixtures/newer-release.mjs';

let p;
let root;
/** The commits of each story. The merge of the first one is on the default branch. */
let of;
before(async () => { p = await platform(); of = sourceIn(p.remote, 2); root = p.clone(); });
after(async () => { await p.close(); cleanTemps(); });

const taskIn = (report) => report.subjects.find((s) => s.kind === 'task');
const checksNow = () => Object.values(p.state.checks).map((c) => c.conclusion);
const inProduction = (minute, more) => resultOf('release', minute, { kind: 'verify', environment: 'production', ...more });
const red = (f) => { f.tests.push(inProduction(200, { status: 'fail' })); };
const oldFacts = (id, task, commits, edit) => ({ ...releaseFacts(edit), id, ref: `release/${id}`, items: [task], commit: commits.merge });

describe('after the newer release delivered the task', () => {
  const id = 'ORD-9001';
  let commits;
  before(() => { [commits] = of; });
  const old = (edit) => oldFacts('r-901', id, commits, edit);

  test('the state begins when the newer release went live, and the check says success', async () => {
    await look(p, root, { release: 'r-901', facts: old() });
    await look(p, root, { release: 'r-901', facts: old(red) });
    const waiting = await look(p, root, { task: id, facts: { ...taskOf(commits), id } });
    assert.deepEqual([waiting.exitCode, taskIn(waiting).state], [1, 'in_release']);
    await look(p, root, { release: 'r-902', facts: newerFacts({ id: 'r-902', commit: commits.later }) });
    const report = await reconcile(p.ctx(root));
    assert.deepEqual([report.exitCode, checksNow()], [0, ['success']], JSON.stringify(report));
    assert.deepEqual(taskIn(report).added.map((s) => [s.to, s.at, s.cause.ref]), [['delivered', at(385), 'release/r-902']]);
    assert.equal((await reconcile(p.ctx(root))).exitCode, 0, 'and a run over everything stays clean');
  });

  test('the record alone tells the story: what failed, and what delivered it', () => {
    const shown = status(p.ctx(root), { key: id });
    assert.deepEqual(shown.tasks[0].production.map((x) => [x.release, x.delivered, x.problems.map((y) => [y.code, y.ref])]), [['r-901', false, [['failed', 'run/1200']]], ['r-902', true, []]]);
    assert.match(renderStatus(shown), /in production: release r-901 failed verify in production \(run\/1200\); delivered with release r-902/);
  });

  for (const [title, facts] of [
    ['a later pass on the first release', () => old((f) => { red(f); f.tests.push(inProduction(210)); })],
    ['the loss of the red result of the first release', () => old()],
  ]) {
    test(`${title} changes nothing`, async () => {
      await look(p, root, { release: 'r-901', facts: facts() });
      const report = await look(p, root, { task: id });
      assert.deepEqual([report.exitCode, taskIn(report).state, taskIn(report).cause.ref, taskIn(report).added], [0, 'delivered', 'release/r-902', []], JSON.stringify(report));
    });
  }

  test('a change of the same task that is merged later does not contradict the record', async () => {
    const report = await look(p, root, { task: id, facts: withChange({ ...taskOf(commits), id }, commits.other, 520) });
    assert.deepEqual([taskIn(report).state, taskIn(report).unconfirmed, taskIn(report).missing], ['delivered', [], [{ change: 'change/400', release: 'r-902' }]], JSON.stringify(report));
    await look(p, root, { task: id, facts: { ...taskOf(commits), id } });
  });

  test('a clone without the commit of that release cannot say so again', async () => {
    const narrow = path.join(tempDir(), 'clone');
    git(path.dirname(narrow), ['clone', '-q', '--single-branch', '-b', 'main', pathToFileURL(p.remote).href, narrow]);
    const report = await reconcile(p.ctx(narrow), { task: id });
    assert.deepEqual([report.exitCode, taskIn(report).state, taskIn(report).added], [2, 'delivered', []], JSON.stringify(report));
    assert.match(taskIn(report).reason, /release r-902 .*cannot tell/);
  });
});

describe('which of the newer releases answers', () => {
  const id = 'ORD-9002';
  let commits;
  before(() => { [, commits] = of; });
  const newer = (release, commit, later, edit) => {
    const facts = newerFacts({ id: release, commit, edit });
    const shift = (v) => (Array.isArray(v) ? v.map(shift) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'at' ? new Date(Date.parse(x) + later * 60_000).toISOString().replace('.000Z', 'Z') : shift(x)])) : v);
    return { release, facts: shift(facts) };
  };

  test('the first that holds the change with nothing against it, whatever lies between', async () => {
    await look(p, root, { release: 'r-911', facts: oldFacts('r-911', id, commits) });
    await look(p, root, { release: 'r-911', facts: oldFacts('r-911', id, commits, red) });
    await look(p, root, newer('r-912', commits.reverted, 0));
    await look(p, root, newer('r-913', commits.inPart, 200));
    const facts = { ...taskOf(commits), id };
    const unread = await look(p, root, { task: id, facts });
    assert.deepEqual([unread.exitCode, taskIn(unread).problems.map((x) => [x.code, x.release])], [2, [['unread', 'r-913']]], JSON.stringify(unread));
    assert.match(renderReconcile(unread), /release r-913 \(commit [0-9a-f]{12}\) is live since .* cannot be told whether it still holds change\/\d+ of this task/);
    await look(p, root, newer('r-914', commits.later, 400));
    await look(p, root, newer('r-914', commits.later, 400, (f) => { f.tests.push(inProduction(200, { skipped: 1 })); }));
    const skipped = await look(p, root, { task: id });
    assert.deepEqual([skipped.exitCode, taskIn(skipped).problems.map((x) => [x.code, x.release])], [2, [['unproven', 'r-914']]], JSON.stringify(skipped));
    await look(p, root, newer('r-915', commits.later, 600));
    const good = await look(p, root, { task: id });
    assert.deepEqual([good.exitCode, taskIn(good).cause.ref], [0, 'release/r-915'], JSON.stringify(good));
  });

  test('a release that the platform now gives another commit no longer proves anything', async () => {
    await look(p, root, newer('r-915', commits.reverted, 600));
    const report = await look(p, root, { task: id });
    assert.notEqual(report.exitCode, 0, JSON.stringify(report));
    assert.deepEqual(taskIn(report).added, []);
  });
});

describe('a second change of the task, merged after the first release went wrong', () => {
  const EXIT = { failed: { yes: 0, no: 1, unknown: 2 }, deleted: { yes: 0, no: 2, unknown: 2 } };
  for (const [n, [name, first]] of SECOND.flatMap((s) => Object.keys(EXIT).map((f) => [s, f])).entries()) {
    test(`it ${name}; in the first release a result was ${first}`, async () => {
      // Every story needs commits of its own, so it has a platform of its own.
      const own = await platform();
      try {
        const [source] = sourceIn(own.remote);
        const { second, from, answer } = secondChangeIn(own.remote, source)[name];
        const clone = own.clone();
        const [id, one, two] = [`ORD-${9100 + n}`, `r-${930 + 2 * n}`, `r-${931 + 2 * n}`];
        const result = (f) => { f.tests.push(inProduction(200, first === 'failed' ? { status: 'fail' } : {})); };
        await look(own, clone, { release: one, facts: oldFacts(one, id, source) });
        await look(own, clone, { release: one, facts: oldFacts(one, id, source, result) });
        if (first === 'deleted') await look(own, clone, { release: one, facts: oldFacts(one, id, source) });
        const facts = taskOf(source, (f) => {
          f.id = id;
          f.changes.push({ at: at(210), ref: 'change/400', closed: null, heads: [{ commit: sha('second'), at: at(210) }], bases: [{ tree: sha('tree-second'), at: at(210) }], merged: { commit: second, at: at(220) } });
        });
        await look(own, clone, { release: two, facts: newerFacts({ id: two, commit: from }) });
        for (const _ of [1, 2]) {
          const report = await look(own, clone, { task: id, facts });
          assert.deepEqual([report.exitCode, taskIn(report).state], [EXIT[first][answer], answer === 'yes' ? 'delivered' : 'in_release'], JSON.stringify(report));
        }
      } finally { await own.close(); }
    });
  }
});

describe('the newer release was built from a revert of the merge', () => {
  const CHANGES = {
    'a file was edited': { 'a.txt': withLines({ 9: 'new' }) },
    'a file was moved': { 'a.txt': null, 'b.txt': withLines({}) },
    'a file was moved and edited': { 'a.txt': null, 'b.txt': withLines({ 9: 'new' }) },
  };
  for (const [n, [title, files]] of Object.entries(CHANGES).entries()) {
    test(`${title}: the task stays in its release, and the text names the change`, async () => {
      const own = await platform();
      try {
        const { write, run, on } = sourceClone(own.remote);
        const start = write({ 'a.txt': withLines({}) });
        on('topic', start);
        const head = write(files);
        on('main', start);
        write({ 'aside.txt': 'aside\n' });
        run('merge', '-q', '--no-ff', '-m', 'merge', 'topic');
        const merge = run('rev-parse', 'HEAD');
        on('back', merge);
        run('revert', '--no-edit', '-m', '1', merge);
        const commits = { head, merge };
        const reverted = run('rev-parse', 'HEAD');
        run('push', '-q', 'origin', 'main', 'back', 'topic');
        const clone = own.clone();
        const [id, one, two] = [`ORD-${9200 + n}`, `r-${960 + 2 * n}`, `r-${961 + 2 * n}`];
        await look(own, clone, { release: one, facts: oldFacts(one, id, commits) });
        await look(own, clone, { release: one, facts: oldFacts(one, id, commits, red) });
        await look(own, clone, { release: two, facts: newerFacts({ id: two, commit: reverted }) });
        const report = await look(own, clone, { task: id, facts: { ...taskOf(commits), id } });
        assert.deepEqual([report.exitCode, taskIn(report).state, taskIn(report).missing], [1, 'in_release', [{ change: 'change/318', release: two }]], JSON.stringify(report));
        assert.deepEqual(Object.values(own.state.checks).map((c) => c.conclusion), ['failure']);
        assert.match(renderReconcile(report), new RegExp(`missing: change/318 is not proven to be in release ${two}`));
      } finally { await own.close(); }
    });
  }
});

test('a release that went back sends nowhere a task that is in production with another one', async () => {
  const id = 'ORD-9003';
  const commits = of[2];
  await look(p, root, { release: 'r-921', facts: oldFacts('r-921', id, commits) });
  await look(p, root, { release: 'r-921', facts: oldFacts('r-921', id, commits, red) });
  const facts = newerFacts({ id: 'r-922', items: [id], commit: commits.later, edit: (f) => { f.tests = f.tests.map((t) => (t.at === at(105) ? { ...t, status: 'fail' } : t)); f.deployments.length = 1; f.observations.length = 1; f.decisions = []; } });
  assert.equal((await look(p, root, { release: 'r-922', facts })).subjects[0].state, 'rejected');
  const report = await look(p, root, { task: id, facts: { ...taskOf(commits), id } });
  assert.deepEqual([report.exitCode, taskIn(report).state], [1, 'in_release'], JSON.stringify(report));
});
