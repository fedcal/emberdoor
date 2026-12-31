// Tests for scripts/patch-cycle-time.mjs, on a small repository with dates of its own.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { main, percentile, patches, forecast } from '../../../scripts/patch-cycle-time.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cycle-time-'));
const shallow = fs.mkdtempSync(path.join(os.tmpdir(), 'cycle-time-shallow-'));
const git = (cwd, args, day) => execFileSync('git', args, { cwd, stdio: 'ignore', env: { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1', ...(day ? { GIT_AUTHOR_DATE: day, GIT_COMMITTER_DATE: day } : {}) } });
const at = (day, hour) => `2026-03-${day}T${hour}:00:00+01:00`;
const commit = (day) => git(root, ['-c', 'user.name=A', '-c', 'user.email=a@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'step'], day);
const tag = (name, day) => git(root, ['-c', 'user.name=A', '-c', 'user.email=a@example.com', '-c', 'tag.gpgsign=false', 'tag', '-a', name, '-m', name], day);

before(() => {
  git(root, ['init', '-q']);
  commit(at('01', '08')); tag('v0.1.9', at('01', '09'));
  commit(at('01', '12')); commit(at('02', '12')); tag('v0.1.10', at('02', '14')); // built on 08:00 of the 1st
  commit(at('05', '10')); tag('v0.2.0', at('05', '11')); // built on 12:00 of the 2nd
  tag('v0.2.1', at('05', '12')); // nothing new
  tag('plugin--v0.2.0', at('05', '12'));
  git(shallow, ['clone', '-q', '--depth', '1', '--branch', 'v0.2.0', `file://${root.split(path.sep).join('/')}`, 'copy']);
});
after(() => [root, shallow].forEach((dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })));

const run = (argv, where = root) => { const out = []; const err = []; return { exit: main(argv, { root: where, print: (t) => out.push(t), warn: (t) => err.push(t) }), out: out.join('\n'), err: err.join('\n') }; };

test('each patch has two durations, and 0.1.10 comes after 0.1.9', () => {
  const rows = patches(root, ['v0.1.10', 'v0.2.0']);
  assert.deepEqual(rows.map((r) => [r.after, r.commits, r.fromFirst, r.fromBase]), [['v0.1.9', 2, 26, 30], ['v0.1.10', 1, 1, 71]]);
});

test('a percentile is a value that was measured', () => {
  const values = [5, 1, 4, 2, 3, 6, 8, 7];
  assert.deepEqual([50, 80, 85, 95].map((p) => percentile(values, p)), [4, 7, 7, 8]);
  assert.equal(percentile([3], 50), 3);
});

test('the forecast adds patches, stays between the shortest and the longest sum, and can be made again', () => {
  const asked = { ahead: 3, trials: 2000 };
  const next = forecast([1, 10], asked);
  assert.deepEqual(next, forecast([1, 10], asked));
  assert.ok(next.p50 >= 3 && next.p95 <= 30 && next.p50 < next.p95);
  assert.deepEqual([forecast([2], asked).p50, forecast([2], asked).p95], [6, 6]);
});

test('measured is 0, and both the table and the JSON hold the figures', () => {
  const table = run(['--tags', 'v0.1.10,v0.2.0', '--ahead', '2']);
  assert.equal(table.exit, 0);
  assert.match(table.out, /\| 2 patches \| p50 \| p80 \| p85 \| p95 \|/);
  assert.match(table.out, /2 patches in a row \(10000 draws, seed 20261231\)/);
  assert.equal(JSON.parse(run(['--tags', 'v0.2.0', '--json']).out).fromBase.p80, 71);
});

test('what cannot be measured is 2, with the reason, and never a figure', () => {
  for (const [argv, why, where] of [
    [['--tags', 'v9.9.9'], /v9\.9\.9 is not a release tag/],
    [['--tags', 'v0.1.9'], /first release/],
    [['--tags', 'v0.2.1'], /holds no commit/],
    [['--tags', 'v0.2.0'], /shallow/, path.join(shallow, 'copy')],
    [['--tags', 'v0.2.0'], /git does not answer/, path.join(shallow)],
    [['--tags', 'main'], /use:/], [[], /use:/], [['--tags', 'v0.2.0', '--ahead', '0'], /use:/], [['--tags', 'v0.2.0', '--trials', '1e4'], /use:/],
  ]) {
    const r = run(argv, where);
    assert.deepEqual([r.exit, r.out], [2, ''], String(argv));
    assert.match(r.err, why);
  }
});
