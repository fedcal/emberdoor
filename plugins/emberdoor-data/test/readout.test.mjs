/** REQ-K410B-014: a result only for an experiment that was written down first and has run to its size. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { difference, sampleSize, tOf, zOf } from '../lib/experiment.mjs';
import { project } from './helpers.mjs';

const REG = { hypothesis: 'A shorter form brings more sign-ups', metric: 'signup', type: 'share', baseline: 0.2, minimumEffect: 0.3, significance: 0.05, power: 0.8, sampleSize: 40, startOn: '2026-11-01', stopRule: 'Only at the size', variants: { a: 'long', b: 'short' }, unitColumn: 'user', variantColumn: 'variant', outcomeColumn: 'done' };
const csv = (a, b, n = 40) => ['user,variant,done', ...Array.from({ length: n }, (_, i) => `a${i},long,${i < a ? 1 : 0}`), ...Array.from({ length: n }, (_, i) => `b${i},short,${i < b ? 1 : 0}`)].join('\n');

function run({ reg = REG, data = csv(8, 24), day = '2026-10-20', commit = true, edit = null } = {}, ...argv) {
  const p = project({ files: { 'e.json': JSON.stringify(reg), 'x.csv': data } });
  if (commit) {
    const git = (...a) => execFileSync('git', a, { cwd: p.root, stdio: 'ignore', env: { ...process.env, GIT_COMMITTER_DATE: `${day}T12:00:00Z`, GIT_AUTHOR_DATE: `${day}T12:00:00Z` } });
    git('init', '-q'); git('add', 'e.json');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'register');
  }
  if (edit) fs.writeFileSync(path.join(p.root, 'e.json'), JSON.stringify(edit));
  return p.script('readout.mjs', 'e.json', ...(argv.length ? argv : ['--export', 'x.csv']));
}
const rules = (r) => r.findings.map((f) => f.rule);

test('registered before the start and complete: effect and interval, exit 0', () => {
  const r = run();
  assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []]);
  assert.ok(r.facts.some((f) => /^effect {2}40\.00 points, 95% interval 18\.\d+ points to 56\.\d+ points$/.test(f)), r.facts.join('\n'));
  assert.doesNotMatch(JSON.stringify(r), /p-value|p =/);
});

test('registered after the start, never committed, or changed since: exit 1', () => {
  assert.deepEqual(rules(run({ day: '2026-11-02' })), ['registered-late']);
  assert.deepEqual(rules(run({ day: '2026-11-01' })), ['registered-late'], 'the same day is not before');
  assert.deepEqual(rules(run({ edit: { ...REG, minimumEffect: 0.31 } })), ['changed-after']);
  assert.equal(run({ commit: false }).code, 2, 'no repository: git cannot say');
  assert.deepEqual(rules(run({ reg: { ...REG, sampleSize: 20 } })), ['too-small']);
});

test('below the registered size, still running or unreadable: exit 2 and no effect', () => {
  for (const r of [run({ data: csv(8, 20, 39) }), run({ reg: { ...REG, endOn: '2099-01-01' } })]) {
    assert.equal(r.code, 2);
    assert.equal(r.result, undefined);
    assert.ok(!r.facts.some((f) => /effect|%/.test(f)), r.facts.join('\n'));
  }
  assert.equal(run({ data: `${csv(8, 24)}\na1,long,1` }).code, 2, 'one unit twice');
  assert.equal(run({ data: csv(8, 24).replace('b3,short,1', 'b3,short,') }).code, 2, 'an empty outcome is not 0');
  assert.equal(run({ data: csv(8, 24).replace('b3,short', 'b3,other') }).code, 2);
  const { significance, ...noChoice } = REG;
  assert.match(run({ reg: noChoice }).unmeasured.join(), /significance/);
});

test('the size it needs, and the arithmetic', () => {
  const { sampleSize: _, ...open } = REG;
  assert.ok(run({ reg: open }, '--size').facts.some((f) => /needed for each variant {2}\d+$/.test(f)));
  assert.equal(zOf(0.975).toFixed(5), '1.95996');
  assert.equal(tOf(0.975, 10).toFixed(3), '2.228');
  assert.equal(sampleSize({ type: 'mean', standardDeviation: 1, minimumEffect: 0.5, significance: 0.05, power: 0.8 }), 63);
  // 56/70 less 48/80, by the score method of Newcombe (Statistics in Medicine, 1998). The paper was not opened: the limits were computed by hand too.
  const ones = (k, n) => Array.from({ length: n }, (_x, i) => (i < k ? 1 : 0));
  const d = difference('share', ones(48, 80), ones(56, 70), 0.05);
  assert.deepEqual([d.low.toFixed(4), d.high.toFixed(4)], ['0.0524', '0.3339']);
  const m = difference('mean', [1, 2, 3, 4, 5], [3, 4, 5, 6, 7], 0.05);
  assert.deepEqual([m.effect, m.low.toFixed(2), m.high.toFixed(2)], [2, '-0.31', '4.31']);
});
