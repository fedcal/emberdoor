// M153 · how many git processes one look starts. Each one costs a person time, on Windows most of all, so the numbers here
// are limits: they may go down. They do not depend on how many tasks, releases and commits there are.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { createGit } from '../lib/git.mjs';
import { changedInEach, hunksOf, hunksOfEach } from '../lib/diff.mjs';
import { createContains, createLook } from '../lib/contains.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { releaseFacts } from './fixtures/history.mjs';
import { CHANGE, newerFacts, shifted, sourceClone, taskOf, withLines } from './fixtures/newer-release.mjs';
import { resultOf } from './fixtures/results-table.mjs';

/**
 * What a look may start. A look that writes the record has the ones for the commit, the push and the mark as well. Four of
 * these are questions: before `read-tree`, `update-index`, `write-tree` and `update-ref`, which can start a program, the settings are asked about.
 */
const LIMIT = { nothingNew: 9, olderDeliveryFiles: 11, laterReleases: 20, toWrite: 14 };
/**
 * The git of Apple has a settings file built in, in a scope that it does not know. Before each call to the remote two
 * more questions find out whether that file is the one of the installation (emberdoor-core/lib/reach-remote.mjs).
 */
const IS_APPLE = /Apple Git/.test(spawnSync('git', ['--version'], { encoding: 'utf8' }).stdout);
const TO_THE_REMOTE = new Set(['ls-remote', 'fetch', 'push']);
const moreWithApple = (ran) => (IS_APPLE ? 2 * ran.filter((command) => TO_THE_REMOTE.has(command)).length : 0);

after(cleanTemps);

/** The git commands that `start` ran, by name. */
async function counted(p, root, start) {
  const ran = [];
  const spawn = (program, args, options) => {
    ran.push(args.find((a, i) => !a.startsWith('-') && args[i - 1] !== '-c'));
    return spawnSync(program, args, options);
  };
  const report = await start(p.ctx(root, { spawn }));
  return { ran, report };
}
const look = (p, root, options) => counted(p, root, (ctx) => reconcile(ctx, options));
const atMost = ({ ran, report }, most, limit = most + moreWithApple(ran)) => assert.ok(ran.length > 0 && ran.length <= limit, `${ran.length} git processes, and ${limit} are allowed: ${ran.join(' ')}\n${JSON.stringify(report)}`);

describe('a look at which nothing is new', () => {
  let p;
  let root;
  before(async () => { p = await platform({ releases: Object.fromEntries(['r-1', 'r-2', 'r-3'].map((id) => [id, { ...releaseFacts(), id, ref: `release/${id}` }])) }); root = p.clone(); });
  after(() => p.close());

  test('the first one writes the record, and no later one asks more, whatever the record holds', async () => {
    for (const release of ['r-1', 'r-2', 'r-3']) {
      const first = await look(p, root, { release });
      assert.equal(first.report.exitCode, 0, JSON.stringify(first.report));
      atMost(first, LIMIT.nothingNew + LIMIT.toWrite);
      atMost(await look(p, root, { release }), LIMIT.nothingNew);
    }
    atMost(await look(p, root, {}), LIMIT.nothingNew);
    atMost(await counted(p, root, (ctx) => verifyLedger(ctx, { fetch: true })), LIMIT.nothingNew + 1);
  });

  test('the steps rest on many versions of the delivery file: they are read together', async () => {
    for (const release of ['r-4', 'r-5', 'r-6']) {
      p.changeTenant(() => {}); // a commit of its own
      p.state.releases[release] = { ...releaseFacts(), id: release, ref: `release/${release}` };
      assert.equal((await look(p, root, { release })).report.exitCode, 0);
    }
    p.changeTenant(() => {});
    const r = await look(p, root, { release: 'r-4' });
    assert.equal(r.report.exitCode, 0, JSON.stringify(r.report));
    atMost(r, LIMIT.olderDeliveryFiles + 5); // four to fetch the newest commit, and one to read it
    atMost(await look(p, root, { release: 'r-4' }), LIMIT.olderDeliveryFiles);
  });
});

describe('later releases with other work on the lines of the tasks: git has to judge each of them for each task', () => {
  const TASKS = ['ORD-1', 'ORD-2', 'ORD-3', 'ORD-4'];
  const fileOf = (id) => `${id}.txt`;
  let p;
  let root;
  let source;
  const inEach = (changed) => Object.fromEntries(TASKS.map((id) => [fileOf(id), withLines(changed)]));
  /** One more release, later than the others, built after more commits. */
  const release = async (n) => {
    for (let i = 0; i < n * 2; i += 1) source.write({ 'aside.txt': `${n} ${i}\n` });
    const commit = source.write(inEach({ ...CHANGE, 5: `repaired ${n}` }));
    source.run('push', '-q', 'origin', 'HEAD:refs/heads/main');
    const facts = shifted(newerFacts({ id: `r-${n}`, commit }), 200 * n);
    p.state.releases[facts.id] = facts;
    const { report } = await look(p, root, { release: facts.id });
    assert.equal(report.subjects[0].state, 'live', JSON.stringify(report));
  };

  before(async () => {
    p = await platform();
    source = sourceClone(p.remote);
    source.write(inEach({}));
    for (const id of TASKS) {
      const commit = source.write({ [fileOf(id)]: withLines(CHANGE) });
      p.state.tasks[id] = { ...taskOf({ head: commit, merge: commit }), id };
    }
    const commit = source.run('rev-parse', 'HEAD');
    source.run('push', '-q', 'origin', 'HEAD:refs/heads/main');
    root = p.clone();
    const facts = { ...releaseFacts(), id: 'r-0', ref: 'release/r-0', items: TASKS, commit };
    p.state.releases['r-0'] = facts;
    await look(p, root, { release: 'r-0' });
    p.state.releases['r-0'] = { ...facts, tests: [...facts.tests, resultOf('release', 200, { kind: 'verify', environment: 'production', status: 'fail' })] };
    await look(p, root, { release: 'r-0' });
  });
  after(() => p.close());

  test('with one later release, and with three of them, and with one task or all: the same limit', async () => {
    await release(1);
    atMost(await look(p, root, { task: TASKS[0] }), LIMIT.laterReleases + LIMIT.toWrite);
    for (const task of TASKS) await look(p, root, { task });
    atMost(await look(p, root, {}), LIMIT.laterReleases);
    await release(2);
    await release(3);
    atMost(await look(p, root, { task: TASKS[0] }), LIMIT.laterReleases);
    const all = await look(p, root, {});
    atMost(all, LIMIT.laterReleases);
    const tasks = all.report.subjects.filter((s) => s.kind === 'task');
    assert.deepEqual(tasks.map((s) => [s.id, s.unproven?.changes[0].cause, s.unproven?.laterCommits.length]), TASKS.map((id) => [id, 'lines', 3]), 'every task got its answer');
  });
});

describe('many questions in one process have the answers that each has alone', () => {
  let p;
  let source;
  let git;
  before(async () => { p = await platform({ tenant: tenant() }); source = sourceClone(p.remote); git = createGit({ root: source.dir, kernel }); });
  after(() => p.close());
  const inTree = (commit) => source.run('rev-parse', `${commit}^{tree}`);

  test('the hunks of files, also of ones that look like a patch, that are not text or that are not there', () => {
    source.write({ '.gitattributes': '*.txt -diff\n' });
    const texts = ['1\n2\n3\n', '1\n3\n', '1\ntwo\n3', '', 'x\0y', 'x\0z', 'diff --git a/0 b/0\n@@ -1 +1 @@\n', 'diff --git a/1 b/1\n@@ -9 +9 @@\n-\n+\n', '\\ No newline\n', 'a\r\nb\r\n'];
    source.write(Object.fromEntries(texts.map((t, i) => [`f${i}`, t])));
    const ids = [...texts.map((_, i) => source.run('rev-parse', `HEAD:f${i}`)), '0'.repeat(40), 'f1'];
    const alone = ids.slice(0, texts.length).flatMap((from) => ids.slice(0, texts.length).map((to) => ({ from, to })));
    // What plain git says of the two files. A line of a file never begins with @@ there, because each has a mark before it.
    const plain = ({ from, to }) => {
      if (from === to) return [];
      const out = spawnSync('git', ['diff', '-U0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-indent-heuristic', '--diff-algorithm=myers', from, to], { cwd: source.dir, encoding: 'latin1' }).stdout;
      const found = [...out.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map(([, a, b = 1, c, d = 1]) => ({ old: { start: Number(a), count: Number(b) }, now: { start: Number(c), count: Number(d) } }));
      return found.length ? found : null;
    };
    const expected = alone.map(plain);
    assert.deepEqual(alone.map(({ from, to }) => hunksOf(git, from, to)), expected, 'one pair at a time');
    assert.deepEqual(hunksOfEach(git, alone), expected);
    assert.ok(expected.filter((h) => h?.length).length > 30 && expected.includes(null), 'the table has hunks, and files without');
    const withBad = ids.map((to) => ({ from: ids[0], to }));
    assert.deepEqual(hunksOfEach(git, withBad), withBad.map(({ from, to }) => hunksOf(git, from, to)));
    const notHere = [...withBad, { from: ids[1], to: 'ab'.repeat(20) }];
    assert.deepEqual(hunksOfEach(git, notHere), notHere.map(({ from, to }) => hunksOf(git, from, to)), 'one that is not here takes no answer from the others');
  });

  test('the differences of trees, with a file that moved, one named like two trees, none at all, and a tree that is not here', () => {
    const one = inTree(source.write({ 'a.txt': withLines({}), 'b.txt': 'b\n' }));
    const two = inTree(source.write({ 'a.txt': null, 'c.txt': withLines({ 3: 'x' }), [`${one} ${one}`]: 'name\n' }));
    const pairs = [{ from: one, to: two }, { from: two, to: one }, { from: one, to: one }, { from: one, to: two }];
    const all = changedInEach(git, pairs);
    assert.deepEqual(all, pairs.map((pair) => changedInEach(git, [pair])[0]));
    assert.deepEqual([all[0].map((e) => [e.from, e.to]), all[2]], [[[`${one} ${one}`, `${one} ${one}`], ['a.txt', 'c.txt']], []]);
    assert.deepEqual(changedInEach(git, [pairs[0], { from: one, to: 'ab'.repeat(20) }]), [all[0], null]);
  });

  test('a commit that was not here when it was asked about, and came later, is seen by the next look', () => {
    source.on('later', 'origin/main');
    source.write({ 'n.txt': withLines({}) });
    const merged = source.write({ 'n.txt': withLines({ 5: 'new' }) });
    const nowhere = 'ab'.repeat(20);
    assert.equal(createContains(git)(nowhere, merged), 'unknown');
    const contains = createContains(git);
    assert.deepEqual([contains(merged, merged), contains(source.write({ 'n.txt': withLines({}) }), merged), contains(source.write({ 'z.txt': 'z\n' }), merged)], ['yes', 'no', 'no']);
  });
});

describe('the history is read from the commit that is before all the merges', () => {
  let p;
  let source;
  before(async () => { p = await platform({ tenant: tenant() }); source = sourceClone(p.remote); });
  after(() => p.close());
  /** git as it is, and every call of it; `alter` changes what one of them is asked. */
  const recorded = (alter = (args, more) => more) => {
    const git = createGit({ root: source.dir, kernel });
    const calls = [];
    return { calls, git: (args, more) => { calls.push({ args, input: more?.input }); return git(args, alter(args, more)); } };
  };

  test('the newer of two changes is asked for first: the older one is found too', () => {
    source.on('two', 'origin/main');
    const older = source.write({ 'one.txt': 'one\n' });
    source.write({ 'aside.txt': 'x\n' });
    const newer = source.write({ 'two.txt': 'two\n' });
    const tip = source.write({ 'aside.txt': 'y\n' });
    const { git, calls } = recorded();
    assert.equal(createContains(git)(tip, newer, [older]), 'yes');
    assert.equal(calls.filter(({ args }) => args[0] === 'rev-list').length, 1, 'one reading is enough');
  });

  test('a git that keeps giving a history in which the merge is missing: could not tell, and it ends', () => {
    source.on('stops', 'origin/main');
    const merged = source.write({ 'one.txt': '1\n' });
    const tips = [2, 3, 4].map((n) => source.write({ 'two.txt': `${n}\n` }));
    // `^<merge>` in place of `^<merge>^@`: the history stops at the merge, and only its edge is there.
    const { git, calls } = recorded((args, more) => (args[0] === 'rev-list' ? { ...more, input: more.input.replaceAll('^@', '') } : more));
    const look = createLook(git);
    look.expect(() => tips.map((commit) => ({ commit, merged, ofTask: [] })));
    for (const tip of tips) assert.deepEqual(look(tip, merged), { has: 'unknown', cause: 'clone', files: [] });
    assert.ok(calls.length < 200, `${calls.length} calls`);
  });

  test('900 changes of one task: no command line is longer than Windows takes, and the older history is not read', () => {
    const start = source.run('rev-parse', 'origin/main');
    const count = 900;
    const file = (name, text) => `M 100644 inline ${name}\ndata ${text.length}\n${text}\n`;
    const commit = (n) => `commit refs/heads/many\nmark :${n + 1}\ncommitter t <t@example.org> ${1_700_000_000 + n} +0000\ndata 1\nx\n${n ? '' : `from ${start}\n`}${file(n ? 'aside.txt' : 'own.txt', `${n}\n`)}\n`;
    const r = spawnSync('git', ['fast-import', '--quiet'], { cwd: source.dir, input: Array.from({ length: count }, (_, n) => commit(n)).join('') });
    assert.equal(r.status, 0, String(r.stderr));
    const commits = source.run('rev-list', '--reverse', `${start}..many`).split('\n');
    assert.equal(commits.length, count);
    const { git, calls } = recorded();
    assert.equal(createContains(git)(commits.at(-1), commits[0], commits.slice(1)), 'yes');
    const longest = Math.max(...calls.map(({ args }) => args.join(' ').length));
    assert.ok(longest < 30_000, `${longest} characters`);
    const read = calls.filter(({ args }) => args[0] === 'rev-list');
    assert.deepEqual(read.map(({ input }) => input.trim().split('\n').at(-1)), [`^${commits[0]}^@`]);
  });
});
