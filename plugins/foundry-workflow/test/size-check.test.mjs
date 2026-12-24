// The size rules R1 to R6 over one plan.v2, run as a real process, and the shared path comparison.
// The six examples are those of the design: three that pass, three that fail.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { samePath } from '../scripts/lib/same-path.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'size-check.mjs');

const CLOSING = 'node --test';
const steps = (testFile) => [
  { kind: 'test', description: 'write it' },
  { kind: 'run', description: 'red', command: `node --test ${testFile}`, expected: 'fail 1' },
  { kind: 'implement', description: 'code' },
  { kind: 'run', description: 'green', command: `node --test ${testFile}`, expected: 'pass 1' },
  { kind: 'commit', description: 'commit' },
];
const task = (id, { create = [], modify = [], test: tests = [`test/${id}.test.js`], ...over } = {}) => ({
  id, title: id, files: { create, modify, test: tests }, steps: steps(tests[0] ?? 'none'), ...over,
});
const plan = (tasks, over = {}) => ({
  schema: 'plan.v2', producedBy: 'x', goal: 'g', reuseSearch: [], tasks,
  closingChecks: [{ command: CLOSING, expected: 'pass' }], ...over,
});
const iface = (name, signature) => ({ name, signature });
const toCsv = iface('toCsv', 'toCsv(rows): string');
const toPdf = iface('toPdf', 'toPdf(rows): Buffer');
const sign = iface('sign', 'sign(claims): string');
const join = (over = {}) => {
  const t = task('T3', {
    modify: ['src/index.js', 'CHANGELOG.md'], test: ['test/export.test.js'],
    dependsOn: ['T1', 'T2'], interfaces: { consumes: [toCsv, toPdf] }, ...over,
  });
  return { ...t, steps: [...t.steps, { kind: 'verify', description: 'all', command: CLOSING, expected: 'pass' }] };
};
const parts = () => [
  task('T1', { create: ['src/csv.js'], interfaces: { produces: [toCsv] } }),
  task('T2', { create: ['src/pdf.js'], interfaces: { produces: [toPdf] } }),
];

describe('size-check', () => {
  let dir;
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'size-check-')); });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (doc) => {
    const file = path.join(dir, 'p.json');
    fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc));
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8', timeout: 20000 });
  };
  const passes = (doc) => {
    const r = run(doc);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  };
  // Every finding line is "task <id>: <rule>: <file or name>"; the set of pairs must be exact.
  const finds = (doc, ...expected) => {
    const r = run(doc);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const got = r.stdout.split('\n').map((l) => /^task (\S+): (R\d):/.exec(l)).filter(Boolean).map((m) => `${m[1]} ${m[2]}`);
    assert.deepEqual([...new Set(got)].sort(), [...expected].sort(), r.stdout);
    return r.stdout;
  };
  const cannotTell = (r, pattern) => {
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, pattern);
    assert.equal(r.stdout, '');
  };

  test('P1: two independent outcomes pass', () => {
    passes(plan([task('T1', { modify: ['src/price.js'] }), task('T2', { modify: ['src/date.js'] })]));
  });
  test('P2: the same file, one after the other, passes', () => {
    passes(plan([task('T1', { modify: ['src/cart.js'] }), task('T2', { modify: ['src/cart.js'], dependsOn: ['T1'] })]));
  });
  test('P3: two parts and a join that owns the shared files and runs the closing checks', () => {
    passes(plan([...parts(), join()]));
  });
  test('F1: two concurrent tasks edit one file', () => {
    const out = finds(plan([task('T1', { modify: ['README.md', 'src/a.js'] }), task('T2', { modify: ['readme.md', 'src/b.js'] })]), 'T2 R5');
    assert.match(out, /readme\.md.*T1/i);
  });
  test('F2: no proof', () => {
    finds(plan([task('T1', { modify: ['src/a.js', 'src/b.js'], test: [] })]), 'T1 R1');
  });
  test('F3: a need that nothing orders', () => {
    const out = finds(plan([
      task('T1', { create: ['src/token.js'], interfaces: { produces: [sign] } }),
      task('T2', { modify: ['src/login.js'], interfaces: { consumes: [sign] } }),
    ]), 'T2 R4');
    assert.match(out, /sign/);
  });

  test('R1: two tests, or a test no run or verify step names', () => {
    finds(plan([task('T1', { test: ['test/a.test.js', 'test/b.test.js'] })]), 'T1 R1');
    finds(plan([{ ...task('T1'), steps: steps('test/T1.test.jsx') }]), 'T1 R1');
  });
  test('R2: a glob, a directory, an absolute path or "..", and brackets stay literal', () => {
    for (const bad of ['src/*.js', 'src/', '.', '/etc/x', 'C:\\x.js', '../x.js']) {
      finds(plan([task('T1', { modify: [bad] })]), 'T1 R2');
    }
    passes(plan([task('T1', { modify: ['app/[id]/page.tsx'] })]));
  });
  test('R3: five files and ten steps pass, one more of either does not', () => {
    const files = (n) => Array.from({ length: n }, (_, i) => `src/${i}.js`);
    const long = (n) => ({ ...task('T1'), steps: [...task('T1').steps, ...Array.from({ length: n - 5 }, () => ({ kind: 'implement', description: 'd' }))] });
    passes(plan([task('T1', { create: files(2), modify: files(5).slice(2) })]));
    finds(plan([task('T1', { modify: files(6) })]), 'T1 R3');
    passes(plan([long(10)]));
    finds(plan([long(11)]), 'T1 R3');
  });
  test('R4: an unknown id, a cycle, and another signature', () => {
    finds(plan([task('T1', { dependsOn: ['T9'] })]), 'T1 R4');
    finds(plan([task('T1', { dependsOn: ['T2'] }), task('T2', { dependsOn: ['T1'] })]), 'T1 R4', 'T2 R4');
    finds(plan([
      task('T1', { interfaces: { produces: [sign] } }),
      task('T2', { dependsOn: ['T1'], interfaces: { consumes: [iface('sign', 'sign(claims, key): string')] } }),
    ]), 'T2 R4');
  });
  test('R4 and R5: a dependency through a third task counts as ordering', () => {
    passes(plan([
      task('T1', { modify: ['src/a.js'], interfaces: { produces: [sign] } }),
      task('T2', { dependsOn: ['T1'] }),
      task('T3', { modify: ['src/a.js'], dependsOn: ['T2'], interfaces: { consumes: [sign] } }),
    ]));
  });
  test('R5: a shared test file between concurrent tasks', () => {
    finds(plan([task('T1', { test: ['test/x.test.js'] }), task('T2', { test: ['./test/x.test.js'] })]), 'T2 R5');
  });
  test('R6: a task that is not a join runs a closing check', () => {
    const t = task('T1');
    const wide = { ...t, steps: [...t.steps, { kind: 'run', description: 'all', command: ` ${CLOSING} `, expected: 'pass' }] };
    finds(plan([wide, task('T2')]), 'T1 R6');
    passes(plan([wide]));
  });

  test('2: the plan cannot be read', () => {
    cannotTell(spawnSync(process.execPath, [SCRIPT, path.join(dir, 'absent.json')], { encoding: 'utf8' }), /missing or not JSON/);
    cannotTell(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }), /usage/);
    cannotTell(run('not json'), /missing or not JSON/);
    cannotTell(run({ schema: 'plan.v1', waves: [] }), /not a plan\.v2/);
    cannotTell(run('null'), /not a plan\.v2/);
  });
  test('2: a list that is not a list, or a task without an id or with a repeated one', () => {
    const t = task('T1');
    for (const doc of [
      plan('T1'), plan([]), plan([{ ...t, steps: 'x' }]), plan([{ ...t, files: { create: 'a', modify: [], test: [] } }]),
      plan([{ ...t, files: undefined }]), plan([{ ...t, dependsOn: 'T2' }]), plan([{ ...t, interfaces: { consumes: 'x' } }]),
      plan([t], { closingChecks: 'x' }), plan([{ ...t, id: undefined }]), plan([t, t]), plan([task('T1', { modify: [3] })]),
    ]) cannotTell(run(doc), /could not tell/);
  });
  test('2: a path that cannot be compared while tasks are concurrent is not a pass', () => {
    cannotTell(run(plan([task('T1', { modify: ['src/*.js'] }), task('T2')])), /src\/\*\.js/);
    finds(plan([task('T1', { modify: ['src/*.js'] }), task('T2', { dependsOn: ['T1'] })]), 'T1 R2');
  });
  test('optional lists may be absent', () => {
    passes(plan([task('T1'), task('T2')], { closingChecks: undefined }));
  });
});

describe('samePath', () => {
  test('one file under two spellings', () => {
    assert.ok(samePath('src/A.js', './src/a.js'));
    assert.ok(samePath('src\\a.js', 'src//a.js'));
    assert.ok(samePath('caf\u00e9.md', 'cafe\u0301.md'));
    assert.ok(!samePath('src/a.js', 'src/a.jsx'));
    assert.ok(!samePath('a.js', 'src/a.js'));
  });
});
