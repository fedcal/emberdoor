// The two scripts behind the review and finish skills, run as real processes on a throwaway
// repository. Each numbered contract line of their headers is a test.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
const [MAJOR, MINOR] = execFileSync('git', ['version'], { encoding: 'utf8' }).match(/\d+/g).map(Number);
/** Before 2.38 git cannot recompute a merge, and review-status says that it could not tell. */
const NEW_GIT = MAJOR > 2 || (MAJOR === 2 && MINOR >= 38) ? {} : { skip: 'this git cannot recompute a merge: it needs 2.38' };
const run = (script, args, cwd) => spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { cwd, encoding: 'utf8' });

describe('review-package', () => {
  let repo;
  let first;
  let second;
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const commit = (name, body) => {
    fs.writeFileSync(path.join(repo, name), body);
    git('add', name);
    git('commit', '-q', '-m', `add ${name}`);
    return git('rev-parse', 'HEAD');
  };
  const pkg = (...args) => run('review-package.mjs', args, repo);
  const fileOf = (r) => r.stdout.split('\n')[0];
  const waveOf = (r) => /^wave: (.+)$/m.exec(r.stdout)?.[1];

  before(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'review-package-'));
    git('init', '-q');
    fs.mkdirSync(path.join(repo, '.emberdoor'));
    first = commit('a.txt', 'one\n');
    second = commit('b.txt', 'two\n');
  });
  after(() => fs.rmSync(repo, { recursive: true, force: true }));

  test('1: a base that is not an ancestor exits 3', () => {
    const r = pkg(second, first);
    assert.equal(r.status, 3);
    assert.match(r.stderr, /not an ancestor/);
  });
  test('1: an empty range exits 3', () => assert.equal(pkg(second, second).status, 3));
  test('2: an unknown ref, an option-like ref and a bad usage exit 2', () => {
    for (const args of [['nope', 'HEAD'], ['--output=x', 'HEAD'], [first], [first, 'HEAD', '--out']]) assert.equal(pkg(...args).status, 2, args.join(' '));
    assert.ok(!fs.existsSync(path.join(repo, 'x')));
  });
  test('3 and 4: the file holds both ids, the diff and the uncommitted count', () => {
    fs.writeFileSync(path.join(repo, 'c.txt'), 'not committed\n');
    const r = pkg(first, 'HEAD');
    assert.equal(r.status, 0, r.stderr);
    const file = fileOf(r);
    assert.match(file.replaceAll('\\', '/'), /\.emberdoor\/scratch\/review\/[0-9a-f]{7}-[0-9a-f]{7}\.diff$/);
    const text = fs.readFileSync(file, 'utf8');
    for (const part of [`base: ${first}`, `head: ${second}`, 'add b.txt', '+two', 'NOT REVIEWED:']) assert.ok(text.includes(part), part);
    assert.ok(!text.includes('not committed'));
  });
  test('3: the diff shows the files as the commits recorded them, also in a clone with a replacement of its own', () => {
    const recorded = git('rev-parse', `${second}:b.txt`);
    fs.writeFileSync(path.join(repo, 'c.txt'), 'three\n');
    git('replace', recorded, git('hash-object', '-w', 'c.txt'));
    const r = pkg(first, second, '--out', 'p.diff');
    git('replace', '-d', recorded);
    assert.equal(r.status, 0, r.stderr);
    const text = fs.readFileSync(path.join(repo, 'p.diff'), 'utf8');
    assert.deepEqual([text.includes('+two'), text.includes('+three')], [true, false]);
  });
  test('7: each round is given a wave of its own, within what the blackboard keeps', () => {
    git('checkout', '-q', '-B', `feat/${'long-'.repeat(20)}`);
    const waves = Array.from({ length: 5 }, () => waveOf(pkg(first, 'HEAD')));
    assert.equal(new Set(waves).size, waves.length, waves.join(' '));
    const shape = new RegExp(`^feat-${'long-'.repeat(9)}-${second.slice(0, 7)}-r\\d{16}$`);
    for (const wave of waves) {
      assert.match(wave, shape);
      assert.ok(wave.length <= 80, `${wave.length} characters`);
      assert.ok(Number.isSafeInteger(Number(wave.split('-r').at(-1))));
    }
    assert.ok(fs.readFileSync(fileOf(pkg(first, 'HEAD')), 'utf8').includes('\nwave: '));
  });
  test('5: a configured external diff driver is not run', () => {
    git('config', 'diff.external', 'no-such-driver-anywhere');
    assert.equal(pkg(first, 'HEAD', '--out', 'p.diff').status, 0);
    assert.ok(fs.readFileSync(path.join(repo, 'p.diff'), 'utf8').includes('+two'));
    git('config', '--unset', 'diff.external');
  });
  test('5: a configured fsmonitor program is not run', () => {
    const marker = path.join(repo, '..', `${path.basename(repo)}.ran`);
    const hook = path.join(repo, '.git', 'monitor.sh');
    fs.writeFileSync(hook, `#!/bin/sh\ntouch "${marker.replaceAll('\\', '/')}"\n`, { mode: 0o755 });
    git('config', 'core.fsmonitor', hook.replaceAll('\\', '/'));
    assert.equal(pkg(first, 'HEAD', '--out', 'p.diff').status, 0);
    const ran = fs.existsSync(marker);
    fs.rmSync(marker, { force: true });
    git('config', '--unset', 'core.fsmonitor');
    assert.ok(!ran);
  });
  test('2: what cannot be written or read exits 2 without a stack trace', () => {
    for (const args of [[first, 'HEAD', '--out', '.emberdoor'], [first, 'HEAD', '--out', 'a.txt/p.diff']]) {
      const r = pkg(...args);
      assert.equal(r.status, 2, r.stderr);
      assert.ok(!/\n\s+at /.test(r.stderr), r.stderr);
    }
  });
  test('6: the file is private and an existing link is replaced, not followed', { skip: process.platform === 'win32' }, () => {
    const file = fileOf(pkg(first, 'HEAD'));
    const target = path.join(repo, 'victim');
    fs.writeFileSync(target, 'keep');
    fs.rmSync(file);
    fs.symlinkSync(target, file);
    assert.equal(pkg(first, 'HEAD').status, 0);
    assert.equal(fs.readFileSync(target, 'utf8'), 'keep');
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  });
  test('6: without .emberdoor the file goes to a new directory, not a predictable name', () => {
    fs.renameSync(path.join(repo, '.emberdoor'), path.join(repo, 'moved'));
    const [one, two] = [pkg(first, 'HEAD'), pkg(first, 'HEAD')].map(fileOf);
    fs.renameSync(path.join(repo, 'moved'), path.join(repo, '.emberdoor'));
    assert.notEqual(path.dirname(one), path.dirname(two));
    for (const f of [one, two]) fs.rmSync(path.dirname(f), { recursive: true, force: true });
  });
  test('4: the packages it wrote do not count as uncommitted work', () => {
    for (const f of ['c.txt', 'p.diff', 'victim']) fs.rmSync(path.join(repo, f), { force: true });
    pkg(first, 'HEAD');
    const file = fileOf(pkg(first, 'HEAD'));
    assert.match(fs.readFileSync(file, 'utf8'), /working tree: clean/);
  });
});

// From here on the files sit where the skills put them: one directory per round, named
// <branch>-<head7>[-rN], holding the review and, beside it, the copy that records dispositions.
// blackboard_write stores under the project root, which need not be the git top level. A wave name
// must therefore differ from the last one without looking at any directory.
describe('a second round where the state folder is not at the top of the work tree', () => {
  let dir;
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const commit = (cwd, name) => {
    fs.writeFileSync(path.join(cwd, name), `${name}\n`);
    git(cwd, 'add', name);
    git(cwd, 'commit', '-q', '-m', name);
    return git(cwd, 'rev-parse', 'HEAD');
  };
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-root-')); });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  /** Two rounds on one commit, stored where the session's project root is. */
  function twoRounds(work, projectRoot, base, head) {
    const finding = { id: 'h-1', severity: 'high', title: 'open' };
    const files = [[finding], []].map((findings) => {
      const wave = /^wave: (.+)$/m.exec(run('review-package.mjs', [base, head], work).stdout)[1];
      const folder = path.join(projectRoot, '.emberdoor', 'blackboard', wave);
      fs.mkdirSync(folder, { recursive: true });
      const file = path.join(folder, 'code-reviewer.json');
      fs.writeFileSync(file, JSON.stringify({ schema: 'review.v2', author: { kind: 'reviewer', name: 'code-reviewer' }, base, head, mergeVerdict: 'ready', findings, declinedToJudge: [] }));
      return file;
    });
    assert.notEqual(files[0], files[1], 'the second round took the directory of the first');
    const r = run('review-status.mjs', ['--head', head, '--base', base, ...files], work);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /open h-1/);
  }

  test('a project in a subfolder of the repository, with its own state folder', () => {
    const repo = path.join(dir, 'mono');
    const project = path.join(repo, 'project');
    fs.mkdirSync(path.join(project, '.emberdoor'), { recursive: true });
    git(dir, 'init', '-q', repo);
    const base = commit(project, 'a.txt');
    twoRounds(project, project, base, commit(project, 'b.txt'));
  });
  test('a session in the main checkout working in a linked worktree', () => {
    const main = path.join(dir, 'main');
    const linked = path.join(dir, 'linked');
    git(dir, 'init', '-q', main);
    const base = commit(main, 'a.txt');
    fs.mkdirSync(path.join(main, '.emberdoor'));
    git(main, 'worktree', 'add', '-q', '-b', 'feat', linked);
    twoRounds(linked, main, base, commit(linked, 'b.txt'));
  });
});

describe('review-status', () => {
  let repo;
  const c = {};
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const write = (file, body) => {
    fs.writeFileSync(path.join(repo, file), body);
    git('add', file);
  };
  const commit = (file, body = `${file}\n`) => {
    write(file, body);
    git('commit', '-q', '-m', file);
    return git('rev-parse', 'HEAD');
  };
  const board = () => path.join(repo, '.emberdoor', 'blackboard');
  const finding = (id, severity = 'high') => ({ id, severity, title: `t ${id}` });
  const unjudged = (id, what) => ({ id, what });
  const fixed = (...ids) => ({ fixed: ids.map((findingId) => ({ findingId, testName: 'x' })) });
  const rejected = (...ids) => ({ rejected: ids.map((findingId) => ({ findingId, evidence: 'x' })) });

  /** Writes one round; `copy` is the receive-review file, holding its own dispositions. */
  function round(from, to, { review = {}, copy, r = 1, by = 'code-reviewer', as = 'feat', kind = by === 'person-review' ? 'person' : 'reviewer' } = {}) {
    const dir = path.join(board(), `${as}-${to.slice(0, 7)}${r > 1 ? `-r${r}` : ''}`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const doc = { schema: 'review.v2', author: { kind, name: by }, base: from, head: to, mergeVerdict: 'ready', findings: [], declinedToJudge: [], ...review };
    const files = [path.join(dir, `${by}.json`)];
    fs.writeFileSync(files[0], JSON.stringify(doc));
    if (copy) {
      files.push(path.join(dir, 'receive-review.json'));
      fs.writeFileSync(files[1], JSON.stringify({ ...doc, dispositions: copy }));
    }
    return files;
  }
  /** Runs with only the given rounds on the board, unless `leftOut` keeps the others in place. */
  const status = (rounds, head, base = c.base, { leftOut = false } = {}) => {
    const wanted = new Set(rounds.flat().map((f) => path.dirname(f)));
    const aside = fs.mkdtempSync(path.join(repo, 'aside-'));
    const moved = leftOut ? [] : fs.readdirSync(board()).filter((n) => !wanted.has(path.join(board(), n)));
    for (const n of moved) fs.renameSync(path.join(board(), n), path.join(aside, n));
    const args = ['--head', head, ...(base ? ['--base', base] : []), ...rounds.flat()];
    const out = run('review-status.mjs', args, repo);
    const reversed = run('review-status.mjs', [...args.slice(0, args.length - rounds.flat().length), ...rounds.flat().reverse()], repo);
    assert.equal(reversed.status, out.status, `the order of the files changed the answer\n${out.stdout}${out.stderr}${reversed.stdout}${reversed.stderr}`);
    for (const n of moved) fs.renameSync(path.join(aside, n), path.join(board(), n));
    fs.rmSync(aside, { recursive: true, force: true });
    return out;
  };
  const is = (r, code, pattern) => {
    assert.equal(r.status, code, r.stdout + r.stderr);
    if (pattern) assert.match(r.stdout + r.stderr, pattern);
  };

  before(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'review-status-'));
    git('init', '-q', '-b', 'main');
    c.base = commit('base.txt');
    git('checkout', '-q', '-b', 'feat');
    c.one = commit('one.txt');
    c.two = commit('two.txt');
    c.three = commit('shared.txt', 'feat\n');
  });
  after(() => fs.rmSync(repo, { recursive: true, force: true }));
  beforeEach(() => fs.rmSync(board(), { recursive: true, force: true }));

  test('1: four findings and three dispositions exit 1 naming the open one', () => {
    const r = status([round(c.base, c.three, { review: { findings: ['A', 'B', 'C', 'D'].map((id) => finding(id)) }, copy: fixed('A', 'B', 'C') })], c.three);
    is(r, 1, /open D \[high\].*no disposition/);
    assert.ok(!/open A/.test(r.stdout));
  });
  test('2 and 3: evidence is required; a high finding needs a human to park it', () => {
    const one = (kind, entry, severity) => status([round(c.base, c.three, { review: { findings: [finding('A', severity)] }, copy: { [kind]: [{ findingId: 'A', ...entry }] } })], c.three);
    for (const [kind, severity] of [['fixed', 'high'], ['rejected', 'high'], ['parked', 'low'], ['deferred', 'low']]) is(one(kind, {}, severity), 1);
    is(one('deferred', { reason: 'later' }), 1);
    is(one('parked', { ruling: 'ship', decidedBy: 'agent' }), 1);
    is(one('parked', { ruling: 'ship', decidedBy: 'human' }), 0, /parked A: ship/);
    is(one('deferred', { reason: 'later' }, 'medium'), 0);
  });
  test('4: a commit nobody reviewed, or outside every range, exits 1', () => {
    is(status([round(c.base, c.two)], c.three, null), 1, /has not been reviewed/);
    is(status([round(c.two, c.three)], c.three), 1, /in no reviewed range/);
    is(status([round(c.base, c.one), round(c.two, c.three)], c.three), 1, /in no reviewed range/);
    is(status([round(c.base, c.two), round(c.two, c.three)], c.three), 0);
  });
  test('4: nothing between base and head is not a pass', () => is(status([round(c.base, c.three)], c.three, c.three), 2, /started from/));

  test('5: a second round on one commit cannot erase an open finding of the first', () => {
    const first = round(c.base, c.three, { review: { mergeVerdict: 'not-ready', findings: [finding('h-1')] }, copy: { parked: [{ findingId: 'h-1', ruling: 'ship', decidedBy: 'agent' }] } });
    const second = round(c.base, c.three, { r: 2, review: { mergeVerdict: 'ready-with-fixes', findings: [finding('m-1', 'medium')] }, copy: rejected('m-1') });
    is(status([first, second], c.three), 1, /open h-1/);
  });
  test('5: an old not-ready stops blocking once its findings are closed', () => {
    const old = round(c.base, c.two, { review: { mergeVerdict: 'not-ready', findings: [finding('A')] }, copy: fixed('A') });
    is(status([old, round(c.two, c.three)], c.three), 0);
    is(status([round(c.base, c.three, { review: { mergeVerdict: 'not-ready', findings: [finding('M', 'medium')] }, copy: rejected('M') })], c.three), 0);
  });
  test('5: a later round on a commit that contains the finding may close it', () => {
    const open = round(c.base, c.two, { review: { findings: [finding('A')] } });
    is(status([open, round(c.two, c.three, { copy: fixed('A') })], c.three), 0);
    is(status([open, round(c.two, c.three)], c.three), 1, /open A/);
    const same = round(c.base, c.two, { r: 2, copy: fixed('A') });
    is(status([open, same, round(c.two, c.three)], c.three), 0);
  });
  test('5: a round that does not contain the finding cannot close it', () => {
    const late = round(c.base, c.three, { review: { findings: [finding('A')] } });
    is(status([round(c.base, c.two, { copy: fixed('A') }), late], c.three), 1, /open A/);
    const second = round(c.base, c.three, { r: 2, review: { findings: [finding('B')] } });
    is(status([round(c.base, c.three, { copy: fixed('B') }), second], c.three), 1, /open B/);
  });
  test('5: a finding reported again by a later round is open again', () => {
    const closed = round(c.base, c.two, { review: { findings: [finding('A')] }, copy: fixed('A') });
    is(status([closed, round(c.base, c.three, { review: { findings: [finding('A')] } })], c.three), 1, /open A/);
  });

  test('6: what was not judged blocks whatever happens to the findings', () => {
    for (const mergeVerdict of ['not-ready', 'ready']) {
      fs.rmSync(board(), { recursive: true, force: true });
      const gap = round(c.base, c.three, { review: { mergeVerdict, findings: [finding('A')], declinedToJudge: [unjudged('u1', 'requirement 3')] }, copy: rejected('A') });
      is(status([gap], c.three), 1, /not judged u1: requirement 3/);
    }
  });
  test('6: only a later round over the same commits clears it', () => {
    const gap = round(c.base, c.two, { review: { mergeVerdict: 'not-ready', declinedToJudge: [unjudged('u1', 'requirement 3')] } });
    is(status([gap, round(c.two, c.three)], c.three), 1, /not judged/);
    is(status([gap, round(c.base, c.three)], c.three), 0);
    fs.rmSync(board(), { recursive: true, force: true });
    const second = round(c.base, c.three, { r: 2, review: { declinedToJudge: [unjudged('u1', 'requirement 3')] } });
    is(status([round(c.base, c.three), second], c.three), 1, /not judged/);
    is(status([second, round(c.base, c.three, { r: 3 })], c.three), 0);
  });
  test('6: after a rewrite, a clean review of the whole branch clears it', () => {
    git('checkout', '-q', '-b', 'rewritten', c.one);
    const gone = commit('gone.txt');
    git('checkout', '-q', 'feat');
    const gap = round(c.base, gone, { review: { declinedToJudge: [unjudged('u1', 'requirement 3')] } });
    is(status([gap, round(c.two, c.three), round(c.base, c.two)], c.three), 1, /not judged/);
    is(status([gap, round(c.base, c.three)], c.three), 0);
  });
  test('6: a gap in a round with an empty range is not cleared by any later round', () => {
    const empty = round(c.two, c.two, { review: { declinedToJudge: [unjudged('u1', 'requirement 3')] } });
    is(status([empty, round(c.base, c.three)], c.three), 1, /not judged/);
  });
  test('6: not-ready with no finding and no reason blocks until a later round covers it', () => {
    const bare = round(c.base, c.two, { review: { mergeVerdict: 'not-ready' } });
    is(status([bare, round(c.two, c.three)], c.three), 1, /not judged/);
    is(status([bare, round(c.base, c.three)], c.three), 0);
  });

  test('7: a round left out of the arguments is not a pass', () => {
    const open = round(c.base, c.two, { review: { findings: [finding('A')] } });
    const last = round(c.base, c.three);
    is(status([last], c.three, c.base, { leftOut: true }), 2, /not given/);
    const copy = round(c.base, c.two, { review: { findings: [finding('A')] }, copy: fixed('A') });
    is(status([open, last], c.three, c.base, { leftOut: true }), 2, /receive-review\.json was not given/);
    is(status([copy, last], c.three), 0);
  });
  test('7: two reviews of different commits in one directory exit 2', () => {
    const files = round(c.base, c.three, { copy: {} });
    const doc = JSON.parse(fs.readFileSync(files[0], 'utf8'));
    fs.writeFileSync(files[0], JSON.stringify({ ...doc, head: c.two }));
    is(status([files], c.three), 2, /two commits/);
  });

  test("7: a round under an earlier branch name, on a commit of this branch, is not left out", () => {
    const open = round(c.base, c.two, { as: 'old-name', review: { findings: [finding('A')] } });
    const last = round(c.base, c.three);
    is(status([last], c.three, c.base, { leftOut: true }), 2, /old-name-.*was not given/);
    is(status([open, last], c.three), 1, /open A/);
  });
  test('6: an unjudged item is disposed of like a serious finding', () => {
    const one = (copy) => status([round(c.base, c.three, { review: { declinedToJudge: [unjudged('u1', 'requirement 3')] }, copy })], c.three);
    is(one({ parked: [{ findingId: 'u1', ruling: 'cannot run here', decidedBy: 'human' }] }), 0, /parked u1/);
    is(one(fixed('u1')), 0);
    is(one({ held: [{ findingId: 'u1', evidence: 'npm test -- load: 1 passing' }] }), 0, /held u1/);
    is(one(rejected('u1')), 1, /not judged u1.*needs a human/);
    is(one({ rejected: [{ findingId: 'u1', evidence: 'out of scope', decidedBy: 'agent' }] }), 1, /needs a human/);
    is(one({ rejected: [{ findingId: 'u1', evidence: 'out of scope', decidedBy: 'human' }] }), 0);
    is(one({ held: [{ findingId: 'u1' }] }), 1, /without evidence/);
    is(one({ parked: [{ findingId: 'u1', ruling: 'x', decidedBy: 'agent' }] }), 1, /not judged u1/);
    is(one({ deferred: [{ findingId: 'u1', reason: 'later' }] }), 1, /not judged u1/);
    is(one({ fixed: [{ findingId: 'u1' }] }), 1, /without testName/);
  });
  test('two unjudged items under one id exit 2', () => {
    const twice = [unjudged('u1', 'requirement 3'), unjudged('u1', 'requirement 4')];
    is(status([round(c.base, c.three, { review: { declinedToJudge: twice }, copy: { held: [{ findingId: 'u1', evidence: 'x' }] } })], c.three), 2, /share the id u1/);
    const files = round(c.base, c.three, { review: { declinedToJudge: [twice[0]] }, copy: {} });
    const doc = JSON.parse(fs.readFileSync(files[1], 'utf8'));
    fs.writeFileSync(files[1], JSON.stringify({ ...doc, declinedToJudge: [twice[1]] }));
    is(status([files], c.three), 2, /share the id u1/);
  });
  test("6: an agent's rejection of an unjudged item does not close the round", () => {
    const gap = round(c.base, c.three, { review: { mergeVerdict: 'not-ready', declinedToJudge: [unjudged('u1', 'requirement 3')] }, copy: rejected('u1') });
    is(status([gap], c.three), 1, /NOT CLOSED/);
    is(status([round(c.base, c.three, { review: { findings: [finding('A')] }, copy: { held: [{ findingId: 'A', evidence: 'x' }] } })], c.three), 1, /open A/);
  });
  test('6: closing one unjudged item does not close another', () => {
    const two = [unjudged('u1', 'requirement 3'), unjudged('u2', 'requirement 4')];
    is(status([round(c.base, c.three, { review: { declinedToJudge: two }, copy: fixed('u1') })], c.three), 1, /not judged u2/);
  });
  test('8: the author decides what a round is, not the file name', () => {
    is(status([round(c.base, c.three, { by: 'person-review', kind: 'reviewer' })], c.three), 0);
    is(status([round(c.base, c.three, { by: 'code-reviewer', kind: 'person' })], c.three), 1, /has not been reviewed/);
  });
  test('8: a self review reviews nothing until a person agrees with it', () => {
    const own = () => round(c.base, c.three, { kind: 'self' });
    const person = (mergeVerdict) => round(c.base, c.three, { r: 2, by: 'person-review', review: { mergeVerdict } });
    is(status([own()], c.three), 1, /self review/);
    is(status([own(), person('not-ready')], c.three), 1);
    is(status([own(), person('ready')], c.three), 0);
    is(status([person('ready')], c.three), 1, /has not been reviewed/);
  });
  test('8: a round directory holding two kinds of author exits 2', () => {
    const files = round(c.base, c.three, { copy: {} });
    const doc = JSON.parse(fs.readFileSync(files[1], 'utf8'));
    fs.writeFileSync(files[1], JSON.stringify({ ...doc, author: { kind: 'self', name: 'x' } }));
    is(status([files], c.three), 2, /kinds of author/);
  });
  test('7: a left-out review is found whatever its file is called', () => {
    const open = round(c.base, c.two, { by: 'other-name', kind: 'reviewer', review: { findings: [finding('A')] } });
    const last = round(c.base, c.three);
    is(status([last], c.three, c.base, { leftOut: true }), 2, /other-name\.json was not given/);
    is(status([open, last], c.three), 1, /open A/);
  });
  test("8: a person's comments neither cover commits nor clear what the reviewer did not judge", () => {
    const person = (over) => round(c.base, c.three, { r: 2, by: 'person-review', ...over });
    is(status([person()], c.three), 1, /has not been reviewed/);
    is(status([round(c.base, c.two), person()], c.three), 1, /no reviewed range|has not been reviewed/);
    const gap = round(c.base, c.three, { review: { declinedToJudge: [unjudged('u1', 'requirement 3')] } });
    is(status([gap, person()], c.three), 1, /not judged/);
    const asked = person({ review: { mergeVerdict: 'not-ready', findings: [finding('P', 'medium')] } });
    is(status([round(c.base, c.three), asked], c.three), 1, /open P/);
    is(status([round(c.base, c.three), person({ review: { findings: [finding('P')] }, copy: fixed('P') })], c.three), 0);
  });

  test('exit 2, never a pass, when it cannot tell', () => {
    const base = { schema: 'review.v2', author: { kind: 'reviewer', name: 'code-reviewer' }, base: c.base, head: c.three, mergeVerdict: 'ready', findings: [], declinedToJudge: [] };
    const { mergeVerdict, ...noVerdict } = base;
    const cases = [
      'not json', { schema: 'review.v1', findings: [] }, noVerdict, { ...base, mergeVerdict: 'fine' }, { ...base, head: 1234567 },
      { ...base, declinedToJudge: 'all of it' }, { ...base, declinedToJudge: ['load'] }, { ...base, author: undefined }, { ...base, author: { kind: 'bot', name: 'x' } }, { ...base, findings: [finding('A', 'urgent')] },
      { ...base, findings: [finding('A'), finding('A', 'low')] }, { ...base, dispositions: fixed('Z') }, { ...base, dispositions: { ignored: [] } },
      ...['constructor', 'toString', '__proto__'].map((key) => `${JSON.stringify(base).slice(0, -1)},"dispositions":{"${key}":[]}}`),
    ];
    const file = path.join(repo, 'r.json');
    for (const doc of cases) {
      fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc));
      is(run('review-status.mjs', [file], repo), 2, /could not tell/);
    }
    for (const args of [[], ['missing.json'], ['--base', c.base, file], ['--head', c.three, '--base', 'no-such-ref', file]]) is(run('review-status.mjs', args, repo), 2);
  });

  describe('merge commits', () => {
    let feat;
    const reviewed = () => round(c.base, feat);
    before(() => {
      feat = c.three;
      git('checkout', '-q', 'main');
      c.main = commit('main.txt');
      git('checkout', '-q', '-b', 'conflicting', c.base);
      c.other = commit('shared.txt', 'main\n');
      git('checkout', '-q', 'feat');
    });
    const branch = (name, from = feat) => git('checkout', '-q', '-B', name, from);
    const merge = (from) => {
      git('merge', '-q', '--no-ff', '-m', `merge ${from}`, from);
      return git('rev-parse', 'HEAD');
    };

    test('an untouched merge of the base branch passes, on HEAD or below it', NEW_GIT, () => {
      branch('m1');
      const merged = merge('main');
      is(status([reviewed()], merged, c.main), 0);
      const next = commit('next.txt');
      is(status([reviewed(), round(merged, next)], next, c.main), 0);
    });
    test('a merge edited by hand needs a review', NEW_GIT, () => {
      branch('m2');
      git('merge', '-q', '--no-ff', '--no-commit', 'main');
      git('rm', '-q', 'one.txt');
      git('commit', '-q', '-m', 'merge and drop');
      const merged = git('rev-parse', 'HEAD');
      is(status([reviewed()], merged, c.main), 1, /has not been reviewed/);
      const next = commit('next.txt');
      is(status([reviewed(), round(merged, next)], next, c.main), 1, /in no reviewed range/);
      is(status([reviewed(), round(feat, next)], next, c.main), 0);
    });
    test('a resolved conflict needs a review', NEW_GIT, () => {
      branch('m3');
      assert.throws(() => merge('conflicting'));
      commit('shared.txt', 'resolved\n');
      const merged = git('rev-parse', 'HEAD');
      const next = commit('next.txt');
      is(status([reviewed(), round(merged, next)], next, c.other), 1, /in no reviewed range/);
    });
    test('a merge of a branch that is not the base needs a review', () => {
      branch('side', c.base);
      const side = commit('side.txt');
      branch('m4');
      const merged = merge(side);
      is(status([reviewed()], merged, c.base), 1, /has not been reviewed/);
      is(status([reviewed(), round(feat, merged)], merged, c.base), 0);
    });
    test('a git that cannot recompute a merge exits 2', { skip: process.platform === 'win32' }, () => {
      branch('m5');
      const merged = merge('main');
      const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'old-git-'));
      const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
      fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nfor a in "$@"; do [ "$a" = merge-tree ] && exit 129; done\nexec "${real}" "$@"\n`, { mode: 0o755 });
      const args = [path.join(SCRIPTS, 'review-status.mjs'), '--head', merged, '--base', c.main, ...reviewed()];
      const r = spawnSync(process.execPath, args, { cwd: repo, encoding: 'utf8', env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
      fs.rmSync(bin, { recursive: true, force: true });
      is(r, 2, /2\.38/);
    });
  });
});
