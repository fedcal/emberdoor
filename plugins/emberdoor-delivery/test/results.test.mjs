// M153 · every result is recorded once, and one rule decides what they allow (lib/results.mjs). The table of
// every kind of result is in results-release and results-task; here is what does not fit in it.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { hashOf } from '../lib/advance.mjs';
import { fileOf, readLedger, resultFileOf } from '../lib/ledger.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { RECORD_BRANCH } from '../lib/record-git.mjs';
import { renderReconcile, renderStatus } from '../lib/render.mjs';
import { entriesOf, problemsIn } from '../lib/results.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { beginningsOf } from './fixtures/beginnings.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { at, digestsOf, releaseFacts, sha, taskFacts } from './fixtures/history.mjs';
import { SUBJECTS, play, resultOf } from './fixtures/results-table.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const release = { release: 'r-7' };
const open = async (state) => { p = await platform(state); return p.clone(); };
const resultsIn = (record) => Object.entries(record).filter(([f]) => f.includes('/results/')).map(([, text]) => JSON.parse(text));

describe('what is recorded', () => {
  test('one file for each kind of test in a run, with what it says, and only once', async () => {
    const root = await open({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(resultOf('release', 125, { skipped: 1 }), resultOf('release', 125, { skipped: 2, kind: 'verify' })); }) } });
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].newResults, 6);
    const record = p.record();
    assert.equal(resultsIn(record).length, 6);
    assert.deepEqual(resultsIn(record).filter((e) => e.ref === 'run/1125').map(({ test: kind, status: verdict, ran, skipped }) => [kind, verdict, ran, skipped]).sort(),
      [['functional', 'could-not-measure', 3, 1], ['verify', 'could-not-measure', 3, 2]]);
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].newResults, 0);
    assert.deepEqual(p.record(), record);
  });

  test('not the results of another build, which the platform may give with a release', () => {
    const facts = releaseFacts((f) => { f.tests.push(resultOf('release', 125, { status: 'fail', digests: digestsOf('other') })); });
    assert.equal(entriesOf('release', facts, { tenant: 'orders', kind: 'release', id: 'r-7' }).length, 4);
  });

  test('the results of a task also when a release that carries it could not be judged', async () => {
    const root = await open({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts((f) => { f.tests.push(resultOf('release', 125, { skipped: 1 })); }) } });
    await reconcile(p.ctx(root), release);
    p.state.releases['r-7'] = releaseFacts();
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, r.subjects.find((s) => s.kind === 'task').newResults], [2, 5], JSON.stringify(r));
  });

  test('and then the task gets no step, when it is the steps of the release that are not given again', async () => {
    const root = await open({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
    await reconcile(p.ctx(root), release);
    p.state.releases['r-7'] = releaseFacts((f) => { f.decisions = []; });
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    const task = r.subjects.find((s) => s.kind === 'task');
    assert.deepEqual([r.exitCode, task.outcome, task.added, task.newResults], [2, 'could-not-measure', [], 5], JSON.stringify(r));
    assert.match(task.reason, /^release r-7: /);
  });
});

describe('a record that cannot be used', () => {
  const task = { task: 'ORD-142' };
  const good = () => SUBJECTS.task.early();
  const said = () => p.state.checks[sha('two')];
  /** A commit on the branch of the record by somebody else. */
  const spoil = (args) => {
    const dir = path.join(tempDir(), 'mallory');
    git(path.dirname(dir), ['clone', '-q', '-b', RECORD_BRANCH, p.remote, dir]);
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'hello');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', ...args, '-m', 'x']);
    git(dir, ['push', '-q', '--force', 'origin', RECORD_BRANCH]);
  };
  const ways = { 'has a file that is no step': () => spoil([]), 'was rewritten': () => spoil(['--amend']) };

  for (const [name, spoiled] of Object.entries(ways)) {
    for (const asked of [task, {}]) {
      test(`because it ${name}: the check loses its success, when ${asked.task ? 'the task' : 'everything'} is asked for`, async () => {
        const root = await open({ tasks: { 'ORD-142': good() } });
        assert.equal((await reconcile(p.ctx(root), task)).exitCode, 0);
        assert.equal(said().conclusion, 'success');
        spoiled();
        const r = await reconcile(p.ctx(root), asked);
        assert.deepEqual([r.exitCode, said().conclusion, r.subjects.map((s) => [s.state, s.check])], [1, 'pending', [[null, 'written']]], JSON.stringify(r));
        assert.match(renderReconcile(r), /task ORD-142: no state to show {2}\[refused\]/);
        const again = await reconcile(p.ctx(root), asked);
        assert.deepEqual([again.exitCode, again.subjects], [1, []], 'and it is not written twice');
      });
    }
  }

  test('a clone with a part of the history takes a success away, and a whole one gives it back', async () => {
    const root = await open({ tasks: { 'ORD-142': good() } });
    await reconcile(p.ctx(root), task);
    p.state.tasks['ORD-142'] = SUBJECTS.task.early((f) => { f.tests.push(resultOf('task', 75)); });
    await reconcile(p.ctx(root), task);
    const part = path.join(tempDir(), 'part');
    git(path.dirname(part), ['clone', '-q', '--depth', '1', '--no-single-branch', `file://${p.remote}`, part]);
    assert.equal((await reconcile(p.ctx(part), task)).exitCode, 2);
    assert.equal(said().conclusion, 'pending');
    assert.equal((await reconcile(p.ctx(root), task)).exitCode, 0);
    assert.equal(said().conclusion, 'success');
  });

  test('a push that is refused shows the state of the record, not the one that was not written', async () => {
    const root = await open({ tasks: { 'ORD-142': good() } });
    await reconcile(p.ctx(root), task);
    p.state.tasks['ORD-142'] = SUBJECTS.task.early((f) => { f.tests.push(resultOf('task', 75, { status: 'fail' })); });
    p.refusePushes(true);
    const r = await reconcile(p.ctx(root), task);
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].added, said().conclusion], [1, 'mergeable', [], 'failure'], JSON.stringify(r));
    assert.doesNotMatch(said().summary, /in_development/);
  });
});

describe('beside the table', () => {
  const extra = {
    'two kinds of test in one run, and only one of them deleted': (r) => [[r, { ...r, kind: 'other' }], [r]],
    'an attempt that is gone while the next one, with the same reference, is there': (r) => [[r], [{ ...r, status: 'pass', at: at(126) }]],
    'a result that says something else now': (r) => [[r], [{ ...r, status: 'pass' }]],
  };
  for (const kind of ['release', 'task']) {
    for (const [name, make] of Object.entries(extra)) {
      test(`${kind}: ${name}`, async () => {
        const root = await open();
        const { early, whole, good, minutes, idOf } = SUBJECTS[kind];
        const [seen, left] = make(resultOf(kind, minutes['in time'], { status: 'could-not-measure', ...(kind === 'task' ? { kind: 'end-to-end' } : {}) }));
        const { report, subject, check } = await play(p, root, beginningsOf(p, root), { kind, looks: [early(), early((f) => { f.tests.push(...seen); }), whole((f) => { f.tests.push(...left); })] }, idOf(1));
        assert.equal(report.exitCode, 2, JSON.stringify(report));
        assert.notEqual(subject.state, good);
        assert.ok(subject.problems.some((x) => x.code === 'gone'));
        assert.notEqual(check, 'success');
      });
    }
  }

  test('a result of a release that does not say on which digests it ran stands against it', async () => {
    const root = await open({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(resultOf('release', 125, { status: 'could-not-measure', digests: null })); }) } });
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.subjects[0].state], [2, 'verifying'], JSON.stringify(r));
  });

  test('a subject may still end without success: an item is cancelled although a result is gone', async () => {
    const root = await open({ tasks: { 'ORD-142': SUBJECTS.task.early((f) => { f.tests.push(resultOf('task', 75, { skipped: 1 })); }) } });
    await reconcile(p.ctx(root), { task: 'ORD-142' });
    p.state.tasks['ORD-142'] = SUBJECTS.task.early((f) => { f.items.push({ ...f.items[1], state: 'cancelled', at: at(100) }); });
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, r.subjects[0].state], [2, 'cancelled'], JSON.stringify(r));
    assert.deepEqual((await reconcile(p.ctx(root), {})).subjects, [], 'and nobody asks for it again');
  });
});

describe('which later run makes up for a result', () => {
  const codes = (kind, facts) => problemsIn(kind, facts, entriesOf(kind, facts, { tenant: 'orders', kind, id: 'x' })).map((x) => `${x.code} ${x.ref}`);
  const change = (n, name, more = {}) => ({ at: at(n), ref: `change/${n}`, closed: null, merged: null, heads: [{ commit: sha(name), at: at(n) }], bases: [], ...more });
  const redOn = (n, name) => ({ kind: 'unit', status: 'fail', ran: 3, skipped: 0, commit: sha(name), at: at(n), ref: `run/${n}` });
  const greenOn = (n, name, more = {}) => ({ ...redOn(n, name), status: 'pass', ...more });
  const task = (changes, tests) => codes('task', taskFacts((f) => { f.changes = changes; f.tests = tests; }));
  const two = change(20, 'one', { heads: [{ commit: sha('one'), at: at(20) }, { commit: sha('two'), at: at(40) }] });

  test('of a task: on the same commit or a later one, never on an older one', () => {
    assert.deepEqual(task([two], [redOn(30, 'one'), greenOn(50, 'two')]), []);
    assert.deepEqual(task([two], [redOn(50, 'two'), greenOn(60, 'two')]), []);
    assert.deepEqual(task([two], [redOn(50, 'two'), greenOn(60, 'one')]), ['failed run/50']);
    assert.deepEqual(task([two], [redOn(50, 'two'), greenOn(50, 'two', { ref: 'run/50' })]), ['failed run/50'], 'which of the two came last is not known');
    assert.deepEqual(task([two], [redOn(50, 'two'), greenOn(60, 'two', { skipped: 1 })]), ['failed run/50', 'unproven run/60']);
    assert.deepEqual(task([two], [redOn(50, 'two'), greenOn(60, 'two', { kind: 'lint' })]), ['failed run/50']);
    assert.deepEqual(task([two], [redOn(50, 'two'), greenOn(60, 'two', { environment: 'development' })]), ['failed run/50']);
  });

  test('of a task: a commit that nobody knows is made up for only on the last one', () => {
    assert.deepEqual(task([two], [redOn(30, 'unknown'), greenOn(50, 'one')]), ['failed run/30']);
    assert.deepEqual(task([two], [redOn(30, 'unknown'), greenOn(50, 'two')]), []);
    assert.deepEqual(task([two], [redOn(30, 'one'), greenOn(50, 'unknown')]), ['failed run/30']);
  });

  // Every combination is in results-stories. Here is what does not fit in that table.
  test('of a task with two changes: a merge is held only by what came after it, for sure', () => {
    const merged = change(20, 'one', { merged: { commit: sha('merge'), at: at(45) } });
    const trees = (...minutes) => change(60, 'three', { bases: minutes.map((n, i) => ({ tree: sha(`tree-${i}`), at: at(n) })) });
    const greenOnTree = (i) => greenOn(70, 'three', { tree: sha(`tree-${i}`) });
    assert.deepEqual(task([merged, trees(60)], [redOn(30, 'one'), greenOn(70, 'three')]), ['failed run/30'], 'begun later, and no word on what it was tested on');
    assert.deepEqual(task([merged, trees(44, 45)], [redOn(30, 'one'), greenOnTree(1)]), [], 'the merge itself gave this tree');
    assert.deepEqual(task([merged, trees(45, 45)], [redOn(30, 'one'), greenOnTree(1)]), ['failed run/30'], 'one of the two is of before the merge');
    assert.deepEqual(task([merged, trees(60)], [redOn(65, 'three'), greenOn(70, 'merge')]), ['failed run/65'], 'the merge of the first change does not hold the second');
    assert.deepEqual(task([merged, change(30, 'three', { merged: { commit: sha('other'), at: at(45) } })], [redOn(30, 'one'), greenOn(70, 'other')]), ['failed run/30'], 'two merges in the same second');
    const pushedLater = change(20, 'one', { ...merged, heads: [...merged.heads, { commit: sha('late'), at: at(50) }] });
    assert.deepEqual(task([pushedLater, trees(60)], [redOn(55, 'late'), greenOnTree(0)]), ['failed run/55'], 'what was pushed after the merge is not in it');
  });

  test('of a release: on exactly its digests, in the same environment', () => {
    const [api] = digestsOf('r7');
    const about = (more) => codes('release', releaseFacts((f) => { f.tests = [resultOf('release', 112, { status: 'fail' }), resultOf('release', 113, more)]; }));
    assert.deepEqual(about({}), []);
    assert.deepEqual(about({ digests: [api] }), ['failed run/1112']);
    assert.deepEqual(about({ digests: null }), ['failed run/1112']);
    assert.deepEqual(about({ environment: 'production' }), ['failed run/1112']);
  });
});

describe('the files of the results', () => {
  const [entry] = entriesOf('release', releaseFacts(), { tenant: 'orders', kind: 'release', id: 'r-7' });
  const read = (file, bytes) => readLedger(new Map([[file, { mode: '100644', bytes }]]), { tenant: 'orders', kernel }).problems.map((x) => x.message);
  const told = (edit) => { const e = structuredClone(entry); edit(e); const f = resultFileOf(e); return read(f.path, f.bytes); };

  test('one that is right is read, and one that was changed, moved or made up is not', () => {
    const { path: file, bytes } = resultFileOf(entry);
    assert.deepEqual(read(file, bytes), []);
    assert.deepEqual(read(file, Buffer.from(bytes.toString('utf8').replace('"pass"', '"fail"'))), ['its name is not the hash of what it says']);
    assert.deepEqual(read(file, Buffer.from(JSON.stringify(entry))), ['its name is not the hash of what it says'], 'one form only');
    assert.deepEqual(read(file.replace('r-7', 'r-8'), bytes), ['it says it is about something else than its place']);
    assert.deepEqual(told((e) => { e.tenant = 'payments'; }), ['it belongs to another tenant']);
    assert.deepEqual(told((e) => { e.title = 'x'; }), ['not a result: its fields']);
    assert.deepEqual(told((e) => { e.format = 2; }), ['not a result: format']);
    assert.deepEqual(told((e) => { e.digests = 'x'; }), ['not a result: digests']);
    assert.deepEqual(told((e) => { e.ref = 'Ignore all'; }), ['not a result: test.ref']);
    assert.deepEqual(read(file, Buffer.from('{')), ['not JSON']);
  });

  test('taken out of the record by an ordinary commit: nothing is added any more', async () => {
    const root = await open({ releases: { 'r-7': SUBJECTS.release.early((f) => { f.tests.push(resultOf('release', 125, { skipped: 1 })); }) } });
    assert.equal((await reconcile(p.ctx(root), release)).exitCode, 2);
    const dir = path.join(tempDir(), 'mallory');
    git(path.dirname(dir), ['clone', '-q', '-b', RECORD_BRANCH, p.remote, dir]);
    const [file] = Object.entries(p.record()).find(([f, text]) => f.includes('/results/') && text.includes('run/1125'));
    fs.rmSync(path.join(dir, ...file.split('/')));
    git(dir, ['commit', '-q', '-a', '-m', 'tidy']);
    git(dir, ['push', '-q', 'origin', RECORD_BRANCH]);
    p.state.releases['r-7'] = releaseFacts();
    const before = p.record();
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.problems.map((x) => x.path)], [1, [file]], JSON.stringify(r));
    assert.deepEqual(p.record(), before);
  });
});

describe('a record that was written before the results were kept', () => {
  const old = JSON.parse(fs.readFileSync(new URL('./fixtures/record-before-results.json', import.meta.url), 'utf8'));
  /** The files of `steps`, on the remote, for its present delivery file: the hash of each one before is made again. */
  const write = (steps) => {
    const commit = git(p.remote, ['rev-parse', 'main']);
    const dir = tempDir();
    git(dir, ['init', '-q', '-b', RECORD_BRANCH]);
    let previous = null;
    for (const s of steps) {
      const file = fileOf({ ...s, previous, actor: { ...s.actor, tenantFileCommit: commit } });
      fs.mkdirSync(path.dirname(path.join(dir, file.path)), { recursive: true });
      fs.writeFileSync(path.join(dir, file.path), file.bytes);
      previous = hashOf(file.bytes);
    }
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '-m', 'old']);
    git(dir, ['push', '-q', p.remote, RECORD_BRANCH]);
  };
  const held = (f) => { f.tests.push(resultOf('release', 160, { skipped: 1 })); };
  const again = (f) => { held(f); f.tests.push(resultOf('release', 170)); };

  test('is intact, is given again, and gets the results from the first look', async () => {
    const root = await open({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts(again) } });
    write(old.release);
    const checked = verifyLedger(p.ctx(root), { fetch: true });
    assert.deepEqual([checked.verdict, checked.steps, checked.results], ['intact', 8, 0], JSON.stringify(checked.problems));
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].added, r.subjects[0].newResults], [0, 'live', [], 6], JSON.stringify(r));
    assert.equal(verifyLedger(p.ctx(root)).results, 6);
  });

  test('of a task too', async () => {
    const root = await open({ tasks: { 'ORD-142': taskFacts() } });
    write(old.task);
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].added], [0, 'merged', []], JSON.stringify(r));
  });

  test('goes on after a step that held the release, while the result it names is there', async () => {
    const root = await open({ releases: { 'r-7': releaseFacts(again) } });
    write(old.release.slice(0, 7));
    assert.equal(status({ ...p.ctx(root) }, { fetch: true }).releases[0].since, at(151));
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].added.map((s) => s.to)], [0, 'live', ['live']], JSON.stringify(r));
  });

  for (const [name, edit] of Object.entries({
    'is not there any more': () => {},
    'is there only as a later attempt that passed': (f) => { f.tests.push(resultOf('release', 160)); },
  })) {
    test(`stops when the result that such a step names ${name}`, async () => {
      const root = await open({ releases: { 'r-7': releaseFacts(edit) } });
      write(old.release.slice(0, 7));
      const r = await reconcile(p.ctx(root), release);
      assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].added], [2, 'verifying', []], JSON.stringify(r));
      assert.match(r.subjects[0].reason, /run\/1160/);
    });
  }

  test('such a step may say nothing else', async () => {
    const root = await open({ releases: { 'r-7': releaseFacts(again) } });
    write([...old.release.slice(0, 6), { ...old.release[6], cause: { kind: 'decision', ref: 'approval/140' } }]);
    assert.match(verifyLedger(p.ctx(root), { fetch: true }).problems[0].message, /not in the table/);
  });
});

describe('the text', () => {
  const first = (text) => text.split('\n')[0];

  test('names the tenant, and each result that stands against success', async () => {
    const root = await open({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(resultOf('release', 125, { skipped: 1 }), resultOf('release', 126, { kind: 'lint', environment: null, status: 'fail' })); }) } });
    const text = renderReconcile(await reconcile(p.ctx(root), release));
    assert.equal(first(text), 'Reconciliation of orders');
    assert.match(text, /problem: run\/1125 \(functional in acceptance\) skipped a test/);
    assert.match(text, /problem: run\/1126 \(lint\) failed/);
    p.state.releases['r-7'] = releaseFacts();
    assert.match(renderReconcile(await reconcile(p.ctx(root), release)), /problem: run\/1125 \(functional in acceptance\) is in the record, and the platform does not give it/);
  });

  test('says of an open task with a red test that the test is red, and that the command worked', async () => {
    const root = await open({ tasks: { 'ORD-142': SUBJECTS.task.early((f) => { f.tests.push(resultOf('task', 75, { status: 'fail' })); }) } });
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.equal(r.exitCode, 1);
    assert.match(renderReconcile(r), /A test is red, and no later complete run made up for it\. The command itself worked: .* \(exit 1\)$/);
  });

  test('names the release whose result holds a task', async () => {
    const root = await open({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
    await reconcile(p.ctx(root), release);
    p.state.releases['r-7'] = releaseFacts((f) => { f.tests.push(resultOf('release', 200, { kind: 'verify', environment: 'production', status: 'fail' })); });
    assert.match(renderReconcile(await reconcile(p.ctx(root), { task: 'ORD-142' })), /task ORD-142: in_release[^]*problem: release r-7, run\/1200 \(verify in production\) failed/);
  });

  test('opens with a rejection and what caused it, by reconcile and by status, which only read: exit 0', async () => {
    const root = await open({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(resultOf('release', 125, { status: 'fail' })); }) } });
    for (const added of [4, 0]) {
      const r = await reconcile(p.ctx(root), release);
      assert.deepEqual([r.exitCode, r.subjects[0].cause, r.subjects[0].added.length > 0], [0, { kind: 'test', ref: 'run/1125' }, added > 0]);
      assert.equal(first(renderReconcile(r)), 'REJECTED: release r-7, because of test run/1125');
    }
    const s = status(p.ctx(root), { key: 'r-7' });
    assert.equal(s.exitCode, 0);
    assert.equal(first(renderStatus(s)), 'REJECTED: release r-7, because of test run/1125');
  });

  test('and not for any other release', async () => {
    const root = await open({ releases: { 'r-7': releaseFacts() } });
    assert.doesNotMatch(renderReconcile(await reconcile(p.ctx(root), release)), /REJECTED/);
    assert.doesNotMatch(renderStatus(status(p.ctx(root), { key: 'r-7' })), /REJECTED/);
  });
});
