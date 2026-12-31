/** M100 · REQ-BENCH-P-002 to -004: `emberdoor bench hooks | compare | noise`. No latency budget, no latency gate. */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { percentile, regressions, spread } from '../lib/bench-hooks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-bench-test-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const run = (p95s) => ({ format: 'emberdoor-bench-hooks', version: 1, n: 50, hooks: Object.fromEntries(Object.entries(p95s).map(([k, v]) => [k, { p50: v - 1, p95: v, max: v + 1, n: 50 }])) });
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

describe('emberdoor bench compare', () => {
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

describe('emberdoor bench noise', () => {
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

describe('emberdoor bench hooks', () => {
  test('measures every hook and publishes p50/p95/max with no budget and no exit 1', () => {
    const out = path.join(dir, 'real.json');
    const r = bench('hooks', '--n', '2', '--out', out);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /guard-bash\s+[\d.]+\s+[\d.]+\s+[\d.]+/);
    assert.match(r.stdout, /no latency budget and no gate/);
    const m = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.deepEqual(Object.keys(m.hooks).sort(), ['connector-gate', 'guard-bash', 'guard-write', 'prompt-context', 'session-start', 'stop-verify', 'stop-verify, 20 MB transcript', 'stop-verify, 50-line transcript', 'track-read']);
    // M94: the two transcripts differ in length only, and the line that compares them is printed.
    // Processor time, which the load of the machine does not stretch as it does the wall time.
    assert.match(r.stdout, /stop-verify: median processor time [\d.]+ ms on a 20 MB transcript, [\d.]+ ms on one of 50 lines \(difference -?[\d.]+ ms\)/);
    for (const [k, h] of Object.entries(m.hooks)) assert.equal(h.cpu50 > 0, k.includes('transcript'), k);
    for (const h of Object.values(m.hooks)) assert.ok(h.p50 > 0 && h.p95 >= h.p50 && h.max >= h.p95 && h.n === 2);
    assert.notEqual(bench('hooks', '--budget').status, 0, 'there is no --budget flag');
  });
});

describe('emberdoor bench hooks --cold (M85, REQ-BENCH-P-008)', () => {
  test('the first start of each hook is a figure of its own, apart from the others', () => {
    const out = path.join(dir, 'cold.json');
    const r = bench('hooks', '--cold', '--n', '2', '--out', out);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const m = JSON.parse(fs.readFileSync(out, 'utf8'));
    for (const [k, h] of Object.entries(m.hooks)) {
      // The two transcript cases start stop-verify again: a second start is not a first one.
      assert.equal(h.cold > 0, !k.includes('transcript'), k);
      assert.equal(h.n, 2, 'the first start is not counted among the runs');
    }
    assert.ok(m.uptimeSeconds > 0, 'how long the machine had been on');
    assert.match(r.stdout, /hook\s+cold\s+p50\s+p95\s+max/);
    assert.match(r.stdout, /cold: the first start .* this command cannot tell whether/);
    assert.equal(bench('compare', out, out).status, 0, 'the file is read as any other');
  });
  test('without --cold nothing says cold', () => {
    const out = path.join(dir, 'warm.json');
    const r = bench('hooks', '--n', '1', '--out', out);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout + fs.readFileSync(out, 'utf8'), /cold|uptime/);
  });
});

/* M100 review F5, F6, F12: nothing comparable is "could not measure", a hook that cannot load is not
 * a timing, and --out never replaces a file or follows a link. */
describe('review F5: compare and noise refuse what they cannot measure', () => {
  const good = file('f5-good.json', run({ 'guard-bash': 30 }));
  const none = file('f5-none.json', { format: 'emberdoor-bench-hooks', version: 1, hooks: {} });
  const other = file('f5-other.json', run({ zzz: 900 }));
  const noP95 = file('f5-nop95.json', { format: 'emberdoor-bench-hooks', version: 1, hooks: { 'guard-bash': { p50: 20 } } });
  const text = file('f5-text.json', { format: 'emberdoor-bench-hooks', version: 1, hooks: { 'guard-bash': { p95: 'x' } } });
  const zero = file('f5-zero.json', { format: 'emberdoor-bench-hooks', version: 1, hooks: { 'guard-bash': { p95: 0 } } });
  for (const [a, b] of [[good, none], [none, good], [good, other], [good, noP95], [noP95, good], [good, text], [zero, good]]) {
    test(`compare ${path.basename(a)} ${path.basename(b)} exits 2`, () => {
      const r = bench('compare', a, b);
      assert.equal(r.status, 2, r.stdout);
      assert.match(r.stdout, /could-not-measure/);
      assert.doesNotMatch(r.stdout, /NaN|no p95 regression/);
    });
  }
  for (const set of [[good, noP95], [noP95, noP95], [zero, zero], [good, none], [good, text]]) {
    test(`noise ${set.map((f) => path.basename(f)).join(' ')} exits 2 without NaN`, () => {
      const r = bench('noise', ...set, '--threshold', '5');
      assert.equal(r.status, 2, r.stdout);
      assert.doesNotMatch(r.stdout, /NaN/);
    });
  }
  test('twin: comparable files still compare (30 to 36 within, 36.1 over)', () => {
    assert.equal(bench('compare', good, file('f5-36.json', run({ 'guard-bash': 36 }))).status, 0);
    assert.equal(bench('compare', good, file('f5-361.json', run({ 'guard-bash': 36.1 }))).status, 1);
  });
  test('a hook present on one side only is named', () => {
    const both = file('f5-both.json', run({ 'guard-bash': 30, 'guard-write': 20 }));
    const r = bench('compare', both, good);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /not compared: guard-write/);
  });
});

describe('review F6 and F12: a broken hook, and --out', () => {
  const broken = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-bench-broken-'));
  after(() => fs.rmSync(broken, { recursive: true, force: true }));
  fs.cpSync(path.join(HERE, '..'), broken, { recursive: true, filter: (s) => !s.includes(`${path.sep}test${path.sep}`) });
  fs.writeFileSync(path.join(broken, 'hooks', 'guard-bash.mjs'), "import './does-not-exist.mjs';\n");
  const brokenCli = (...args) => spawnSync('node', [path.join(broken, 'bin', 'emberdoor.mjs'), ...args], { encoding: 'utf8', cwd: dir, timeout: 120_000 });

  test('bench hooks exits 2 when a hook cannot load', () => {
    const r = brokenCli('bench', 'hooks', '--n', '1');
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /could-not-measure/);
  });
  test('gates corpus exits 2 when the gate hook cannot load', () => {
    const r = brokenCli('gates', 'corpus');
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /could-not-measure/);
  });
  test('bench hooks --out --force replaces a regular file but never follows a link', { skip: process.platform === 'win32' }, () => {
    const keep = path.join(dir, 'f12-force.txt');
    fs.writeFileSync(keep, 'old\n');
    assert.equal(bench('hooks', '--n', '1', '--out', keep, '--force').status, 0);
    assert.equal(JSON.parse(fs.readFileSync(keep, 'utf8')).format, 'emberdoor-bench-hooks');
    const target = path.join(dir, 'f12-target.txt');
    fs.writeFileSync(target, 'precious\n');
    const link = path.join(dir, 'f12-force-link.json');
    fs.symlinkSync(target, link);
    assert.equal(bench('hooks', '--n', '1', '--out', link, '--force').status, 2);
    assert.equal(fs.readFileSync(target, 'utf8'), 'precious\n');
  });

  test('bench hooks --out refuses an existing file and a link, and writes a new one', { skip: process.platform === 'win32' }, () => {
    const keep = path.join(dir, 'f12-keep.txt');
    fs.writeFileSync(keep, 'precious\n');
    const link = path.join(dir, 'f12-link.json');
    fs.symlinkSync(keep, link);
    for (const target of [keep, link]) {
      const r = bench('hooks', '--n', '1', '--out', target);
      assert.equal(r.status, 2, r.stdout);
    }
    assert.equal(fs.readFileSync(keep, 'utf8'), 'precious\n');
    const fresh = path.join(dir, 'f12-new.json');
    assert.equal(bench('hooks', '--n', '1', '--out', fresh).status, 0);
    assert.equal(JSON.parse(fs.readFileSync(fresh, 'utf8')).format, 'emberdoor-bench-hooks');
  });
});
