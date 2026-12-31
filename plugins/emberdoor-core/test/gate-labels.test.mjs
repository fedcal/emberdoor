/** M100 · REQ-BENCH-E-004: `emberdoor gates report --labels` reproduces the benchmark's section 1.4 table. */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { wilson, parseLabels, agreement, readLabelFile } from '../lib/gate-labels.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FX = path.join(HERE, 'fixtures', 'gate-labels');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const run = (...args) => spawnSync('node', [CLI, 'gates', 'report', ...args], { encoding: 'utf8', cwd: HERE });

describe('Wilson interval', () => {
  test('matches the benchmark values', () => {
    assert.deepEqual(wilson(2, 4), [15, 85]);
    assert.deepEqual(wilson(0, 4), [0, 49]);
    assert.deepEqual(wilson(4, 11), [15.2, 64.6]);
    assert.deepEqual(wilson(5, 11), [21.3, 72]);
    assert.deepEqual(wilson(0, 10), [0, 27.8]);
    assert.equal(wilson(0, 0), null);
  });
});

describe('gates report --labels', () => {
  const a = path.join(FX, 'labels-a.jsonl');
  const b = path.join(FX, 'labels-b.jsonl');

  test('23 labels reproduce section 1.4 and say "single labeller: not a kappa"', () => {
    const r = run('--labels', a);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /all blocks: n=11\n  pattern-correct: 4-5\/11, 36\.4-45\.5% \[15\.2, 64\.6\] \/ \[21\.3, 72\]\n  harm-averted:    0-1\/11, 0\.0-9\.1% \[0, 25\.9\] \/ \[1\.6, 37\.7\]/);
    assert.match(r.stdout, /all escalations: n=12\n  pattern-correct: 2-7\/12, 16\.7-58\.3% \[4\.7, 44\.8\] \/ \[32, 80\.7\]/);
    assert.match(r.stdout, /all gate events: n=23\n  pattern-correct: 6-12\/23, 26\.1-52\.2% \[12\.5, 46\.5\] \/ \[33, 70\.8\]\n  harm-averted:    2-3\/23, 8\.7-13\.0% \[2\.4, 26\.8\] \/ \[4\.5, 32\.1\]/);
    assert.match(r.stdout, /rm-recursive-force: n=4\n  pattern-correct: 2\/4, 50\.0% \[15, 85\]/);
    assert.match(r.stdout, /read-before-write: n=10\n  pattern-correct: 0-5\/10, 0\.0-50\.0% \[0, 27\.8\] \/ \[23\.7, 76\.3\]/);
    assert.match(r.stdout, /single labeller: not a kappa/);
    assert.match(r.stdout, /agreement not measured/);
  });

  test('two files from two labellers give a kappa; the same labeller twice does not', () => {
    const two = run('--labels', a, '--labels', b);
    assert.equal(two.status, 0);
    assert.match(two.stdout, /Cohen's kappa \(pattern, 23 events labelled by both\): 0\.\d+/);
    assert.doesNotMatch(two.stdout, /not a kappa/);
    const same = run('--labels', a, '--labels', a);
    assert.match(same.stdout, /agreement not measured: both files name the same labeller/);
    assert.doesNotMatch(same.stdout, /Cohen/);
  });

  test('agreement of identical files is 1', () => {
    const x = readLabelFile(a);
    assert.equal(agreement(x, x).kappa, 1);
  });

  test('exit 2 when the file cannot be read or holds no label; invalid lines are counted, not echoed', () => {
    assert.equal(run('--labels', path.join(FX, 'missing.jsonl')).status, 2);
    const p = parseLabels('not json\n{"gate":"rm-recursive-force","kind":"blocked","pattern":"tp","harm":"no","labeller":"x"}\n{"gate":"Bad Gate"}\n');
    assert.equal(p.labels.length, 1);
    assert.equal(p.rejected, 2);
  });

  test('exit 1 on a usage error', () => {
    assert.equal(run('--labels').status, 1);
    assert.equal(run('--labels', a, '--json').status, 1);
  });
});

/* M100 review F13: duplicate ids, one reason per case, and no kappa from too few pairs. */
describe('review F13: label report wording', () => {
  const fs = process.getBuiltinModule('node:fs');
  const os = process.getBuiltinModule('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-labels-'));
  const L = (id, pattern, labeller) => ({ id, gate: 'git-push-force', kind: 'blocked', pattern, harm: 'yes', labeller, date: '2026-12-17' });
  const w = (name, rows) => { const f = path.join(tmp, name); fs.writeFileSync(f, `${rows.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n')}\n`); return f; };

  test('the same id labelled three times counts once; the repeats are rejected', () => {
    const p = parseLabels([L('g1', 'tp', 'anna'), L('g1', 'tp', 'anna'), L('g1', 'fp', 'anna')].map((x) => JSON.stringify(x)).join('\n'));
    assert.equal(p.labels.length, 1);
    assert.equal(p.rejected, 2);
  });
  test('an empty second file is named as such, not as the same labeller', () => {
    const r = run('--labels', w('a.jsonl', [L('g1', 'tp', 'anna')]), '--labels', w('e.jsonl', ['junk']));
    assert.match(r.stdout, /agreement not measured: file 2 holds no valid label/);
    assert.doesNotMatch(r.stdout, /same labeller/);
  });
  test('a file with two labellers is named as such', () => {
    const r = run('--labels', w('two.jsonl', [L('g1', 'tp', 'anna'), L('g2', 'fp', 'bruno')]), '--labels', w('c.jsonl', [L('g1', 'tp', 'carla'), L('g2', 'fp', 'carla')]));
    assert.match(r.stdout, /agreement not measured: file 1 names more than one labeller/);
  });
  test('one shared event prints no kappa: too few pairs', () => {
    const r = run('--labels', w('o1.jsonl', [L('g1', 'tp', 'anna')]), '--labels', w('o2.jsonl', [L('g1', 'fp', 'bruno')]));
    assert.match(r.stdout, /agreement not measured: too few pairs \(1 event labelled by both; at least 10 needed\)/);
    assert.doesNotMatch(r.stdout, /Cohen's kappa/);
  });
  test('unanimous labels say why kappa is undefined', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `g${i}`);
    const r = run('--labels', w('u1.jsonl', ids.map((i) => L(i, 'tp', 'anna'))), '--labels', w('u2.jsonl', ids.map((i) => L(i, 'tp', 'bruno'))));
    assert.match(r.stdout, /agreement not measured: kappa is undefined when every label is the same/);
  });
  test('twin: two labellers and enough pairs print a kappa', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `g${i}`);
    const r = run('--labels', w('k1.jsonl', ids.map((i, n) => L(i, n % 2 ? 'tp' : 'fp', 'anna'))), '--labels', w('k2.jsonl', ids.map((i, n) => L(i, n % 3 ? 'tp' : 'fp', 'bruno'))));
    assert.match(r.stdout, /Cohen's kappa \(pattern, 12 events labelled by both\): -?\d/);
  });
});
