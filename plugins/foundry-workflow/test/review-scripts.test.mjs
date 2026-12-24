// The two scripts behind the review and finish skills, run as real processes on a throwaway
// repository. Each numbered contract line of their headers is a test.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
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

  before(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'review-package-'));
    git('init', '-q');
    fs.mkdirSync(path.join(repo, '.foundry'));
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
    const file = r.stdout.trim();
    assert.match(file.replaceAll('\\', '/'), /\.foundry\/scratch\/review\/[0-9a-f]{7}-[0-9a-f]{7}\.diff$/);
    const text = fs.readFileSync(file, 'utf8');
    for (const part of [`base: ${first}`, `head: ${second}`, 'add b.txt', '+two', 'NOT REVIEWED:']) assert.ok(text.includes(part), part);
    assert.ok(!text.includes('not committed'));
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
    for (const args of [[first, 'HEAD', '--out', '.foundry'], [first, 'HEAD', '--out', 'a.txt/p.diff']]) {
      const r = pkg(...args);
      assert.equal(r.status, 2, r.stderr);
      assert.ok(!/\n\s+at /.test(r.stderr), r.stderr);
    }
  });
  test('6: the file is private and an existing link is replaced, not followed', { skip: process.platform === 'win32' }, () => {
    const file = pkg(first, 'HEAD').stdout.trim();
    const target = path.join(repo, 'victim');
    fs.writeFileSync(target, 'keep');
    fs.rmSync(file);
    fs.symlinkSync(target, file);
    assert.equal(pkg(first, 'HEAD').status, 0);
    assert.equal(fs.readFileSync(target, 'utf8'), 'keep');
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  });
  test('6: without .foundry the file goes to a new directory, not a predictable name', () => {
    fs.renameSync(path.join(repo, '.foundry'), path.join(repo, 'moved'));
    const [one, two] = [pkg(first, 'HEAD'), pkg(first, 'HEAD')].map((r) => r.stdout.trim());
    fs.renameSync(path.join(repo, 'moved'), path.join(repo, '.foundry'));
    assert.notEqual(path.dirname(one), path.dirname(two));
    for (const f of [one, two]) fs.rmSync(path.dirname(f), { recursive: true, force: true });
  });
  test('4: the packages it wrote do not count as uncommitted work', () => {
    for (const f of ['c.txt', 'p.diff', 'victim']) fs.rmSync(path.join(repo, f), { force: true });
    pkg(first, 'HEAD');
    const file = pkg(first, 'HEAD').stdout.trim();
    assert.match(fs.readFileSync(file, 'utf8'), /working tree: clean/);
  });
});

describe('review-status', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-status-'));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const HEAD = 'abcdef0123456789';
  const finding = (id, severity = 'high') => ({ id, severity, title: `t ${id}` });
  const review = (over = {}) => ({ schema: 'review.v2', head: HEAD, mergeVerdict: 'ready', findings: [], declinedToJudge: [], ...over });
  let n = 0;
  const status = (docs, ...args) => {
    const files = docs.map((d) => {
      n += 1;
      const file = path.join(dir, `r${n}.json`);
      fs.writeFileSync(file, typeof d === 'string' ? d : JSON.stringify(d));
      return file;
    });
    return run('review-status.mjs', [...args, ...files], dir);
  };
  const withDisposition = (status_, entry, severity) => review({ findings: [finding('A', severity)], dispositions: { [status_]: [{ findingId: 'A', ...entry }] } });

  test('1: four findings and three dispositions exit 1 naming the open one', () => {
    const r = status([review({
      findings: ['A', 'B', 'C', 'D'].map((id) => finding(id)),
      dispositions: { fixed: ['A', 'B', 'C'].map((findingId) => ({ findingId, testName: 'x' })) },
    })]);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /open D \[high\].*no disposition/);
    assert.ok(!/open A/.test(r.stdout));
  });
  test('2: a disposition without its evidence stays open', () => {
    for (const [kind, severity] of [['fixed', 'high'], ['rejected', 'high'], ['parked', 'low'], ['deferred', 'low']]) {
      assert.equal(status([withDisposition(kind, {}, severity)]).status, 1, kind);
    }
  });
  test('3: a high finding cannot be deferred or parked by an agent; a human may park it', () => {
    assert.equal(status([withDisposition('deferred', { reason: 'later' })]).status, 1);
    assert.equal(status([withDisposition('parked', { ruling: 'ship', decidedBy: 'agent' })]).status, 1);
    const human = status([withDisposition('parked', { ruling: 'ship', decidedBy: 'human' })]);
    assert.equal(human.status, 0, human.stdout);
    assert.match(human.stdout, /parked A: ship/);
    assert.equal(status([withDisposition('deferred', { reason: 'later' }, 'medium')]).status, 0);
  });
  test('4: a commit nobody reviewed exits 1', () => {
    assert.equal(status([review()], '--head', HEAD).status, 0);
    const r = status([review()], '--head', '1234567aaaa');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /has not been reviewed/);
  });
  test('5: not-ready with no finding blocks', () => {
    assert.equal(status([review({ mergeVerdict: 'not-ready' })], '--head', HEAD).status, 1);
  });
  test('5: findings closed in an earlier round do not answer for a not-ready review of HEAD', () => {
    const earlier = review({ head: '1111111', findings: [finding('A')], dispositions: { fixed: [{ findingId: 'A', testName: 'x' }] } });
    const now = review({ mergeVerdict: 'not-ready', declinedToJudge: ['requirement 3'] });
    const r = status([earlier, now], '--head', HEAD);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /not-ready/);
  });
  test('5: closing a medium finding does not explain not-ready; closing a high one does', () => {
    const notReady = (severity) => review({ mergeVerdict: 'not-ready', findings: [finding('A', severity)], dispositions: { fixed: [{ findingId: 'A', testName: 'x' }] } });
    assert.equal(status([notReady('medium')], '--head', HEAD).status, 1);
    assert.equal(status([notReady('high')], '--head', HEAD).status, 0);
  });
  test('5: the dispositions copy of a superseded round does not keep its not-ready alive', () => {
    const copy = review({ mergeVerdict: 'not-ready', findings: [finding('A', 'medium')], dispositions: { rejected: [{ findingId: 'A', evidence: 'x' }] } });
    assert.equal(status([review(), copy], '--head', HEAD).status, 0);
    assert.equal(status([copy], '--head', HEAD).status, 1, 'alone it is still the only verdict');
  });
  test('6: a disposition does not answer for a finding listed again by a later file', () => {
    const closed = review({ findings: [finding('A')], dispositions: { fixed: [{ findingId: 'A', testName: 'x' }] } });
    assert.equal(status([closed, review({ findings: [finding('A')] })]).status, 1);
  });
  test('exit 2 on a verdict, head or disposition key it cannot read', () => {
    const { mergeVerdict, ...noVerdict } = review();
    const cases = [noVerdict, review({ mergeVerdict: 'fine' }), review({ head: 1234567 }), review({ declinedToJudge: 'all of it' })];
    for (const key of ['constructor', 'toString', '__proto__']) {
      cases.push(`{"schema":"review.v2","head":"${HEAD}","mergeVerdict":"ready","findings":[],"declinedToJudge":[],"dispositions":{"${key}":[]}}`);
    }
    for (const doc of cases) {
      const r = status([doc]);
      assert.equal(r.status, 2, `${JSON.stringify(doc)} ${r.stderr}`);
      assert.match(r.stderr, /could not tell/);
    }
  });
  test('6: a later file closes an earlier finding', () => {
    const open = review({ findings: [finding('A')] });
    const closed = review({ findings: [finding('A')], dispositions: { fixed: [{ findingId: 'A', testName: 'x' }] } });
    assert.equal(status([open, closed]).status, 0);
    assert.equal(status([open]).status, 1);
  });
  test('exit 2, never a pass, when it cannot tell', () => {
    const cases = [
      [],
      ['not json'],
      [{ schema: 'review.v1', findings: [] }],
      [review({ findings: [finding('A', 'urgent')] })],
      [review({ findings: [finding('A')] }), review({ findings: [finding('A', 'low')] })],
      [review({ dispositions: { fixed: [{ findingId: 'Z', testName: 'x' }] } })],
      [review({ dispositions: { ignored: [] } })],
    ];
    for (const docs of cases) assert.equal(status(docs).status, 2, JSON.stringify(docs));
    assert.equal(run('review-status.mjs', ['missing.json'], dir).status, 2);
  });
});

describe('review-status --base: the reviews must cover every commit', () => {
  let repo;
  const shas = [];
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  before(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'review-cover-'));
    git('init', '-q');
    for (let i = 0; i < 4; i += 1) {
      git('commit', '-q', '--allow-empty', '-m', `c${i}`);
      shas.push(git('rev-parse', 'HEAD'));
    }
  });
  after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const status = (ranges, base = shas[0]) => {
    const files = ranges.map(([from, to, over], i) => {
      const file = path.join(repo, `r${i}.json`);
      fs.writeFileSync(file, JSON.stringify({ schema: 'review.v2', base: from, head: to, mergeVerdict: 'ready', findings: [], declinedToJudge: [], ...over }));
      return file;
    });
    return run('review-status.mjs', ['--head', shas[3], '--base', base, ...files], repo);
  };

  test('consecutive rounds cover the branch', () => {
    const r = status([[shas[0], shas[2]], [shas[2], shas[3]]]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });
  test('the last round does not answer for commits no round saw', () => {
    for (const ranges of [[[shas[2], shas[3]]], [[shas[0], shas[1]], [shas[2], shas[3]]]]) {
      const r = status(ranges);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stdout, /in no reviewed range/);
    }
  });
  test('a round that judged nothing covers nothing', () => {
    const rounds = [[shas[0], shas[2], { mergeVerdict: 'not-ready', declinedToJudge: ['requirement 2'] }], [shas[2], shas[3]]];
    const r = status(rounds);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /in no reviewed range/);
  });
  test('a range git cannot read covers nothing, and an unreadable base exits 2', () => {
    assert.equal(status([['f'.repeat(40), shas[3]]]).status, 1);
    assert.equal(status([[shas[0], shas[3]]], 'no-such-ref').status, 2);
  });
});
