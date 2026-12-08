/** M100 · REQ-BENCH-P-002 to -004: `foundry bench hooks | compare | noise`. No latency budget, no latency gate. */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { percentile, regressions, spread } from '../lib/bench-hooks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'foundry.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-bench-test-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const run = (p95s) => ({ format: 'foundry-bench-hooks', version: 1, n: 50, hooks: Object.fromEntries(Object.entries(p95s).map(([k, v]) => [k, { p50: v - 1, p95: v, max: v + 1, n: 50 }])) });
const file = (name, o) => { const f = path.join(dir, name); fs.writeFileSync(f, JSON.stringify(o)); return f; };
const bench = (...args) => spawnSync('node', [CLI, 'bench', ...args], { encoding: 'utf8', cwd: HERE });

describe('bench math', () => {
  test('nearest-rank percentiles', () => {
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50), 5);
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95), 10);
    assert.equal(percentile([], 95), null);
  });
  test('regressions and spread', () => {
    assert.deepEqual(regressions(run({ a: 100 }), run({ a: 119 }), 20), []);
    assert.equal(regressions(run({ a: 100 }), run({ a: 121 }), 20)[0].pct, 21);
    assert.equal(spread([run({ a: 100 }), run({ a: 110 }), run({ a: 105 })]), 9.52);
  });
});

describe('foundry bench compare', () => {
  test('exits 1 on a p95 regression above the threshold, 0 within it', () => {
    const base = file('base.json', run({ 'guard-bash': 100, 'guard-write': 100 }));
    const worse = file('worse.json', run({ 'guard-bash': 100, 'guard-write': 150 }));
    const same = file('same.json', run({ 'guard-bash': 105, 'guard-write': 90 }));
    const bad = bench('compare', base, worse, '--threshold', '20');
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /regression: guard-write p95 100 ms -> 150 ms \(\+50%/);
    assert.equal(bench('compare', base, same, '--threshold', '20').status, 0);
  });
  test('exit 2 on an unreadable or foreign file', () => {
    const base = file('b2.json', run({ a: 1 }));
    assert.equal(bench('compare', base, path.join(dir, 'missing.json')).status, 2);
    assert.equal(bench('compare', base, file('foreign.json', { hooks: {} })).status, 2);
  });
});

describe('foundry bench noise', () => {
  test('rejects a threshold tighter than the measured spread, accepts a looser one', () => {
    const a = file('n1.json', run({ x: 100 }));
    const b = file('n2.json', run({ x: 110 }));
    const tight = bench('noise', a, b, '--threshold', '5');
    assert.equal(tight.status, 1);
    assert.match(tight.stdout, /rejected: a 5% threshold is tighter than the measured spread of 10%/);
    assert.equal(bench('noise', a, b, '--threshold', '20').status, 0);
    assert.equal(bench('noise', a, b).status, 0);
  });
});

describe('foundry bench hooks', () => {
  test('measures every hook and publishes p50/p95/max with no budget and no exit 1', () => {
    const out = path.join(dir, 'real.json');
    const r = bench('hooks', '--n', '2', '--out', out);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /guard-bash\s+[\d.]+\s+[\d.]+\s+[\d.]+/);
    assert.match(r.stdout, /no latency budget and no gate/);
    const m = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.deepEqual(Object.keys(m.hooks).sort(), ['connector-gate', 'guard-bash', 'guard-write', 'prompt-context', 'session-start', 'stop-verify', 'track-read']);
    for (const h of Object.values(m.hooks)) assert.ok(h.p50 > 0 && h.p95 >= h.p50 && h.max >= h.p95 && h.n === 2);
    assert.notEqual(bench('hooks', '--budget').status, 0, 'there is no --budget flag');
  });
});
