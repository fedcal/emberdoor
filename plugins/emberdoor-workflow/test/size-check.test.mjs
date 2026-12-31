// size-check.mjs: each rule on a plan that breaks it alone, and three plans that break none. Run as a real process.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, '..', 'scripts', 'size-check.mjs');
const PLANS = path.join(HERE, 'fixtures', 'plans');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'size-check-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const start = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
const example = (name) => JSON.parse(fs.readFileSync(path.join(PLANS, `${name}.json`), 'utf8'));
/** The example with one change, checked: `[task, rule]` of each finding. */
function check(name, change, ...args) {
  const plan = example(name);
  change(plan);
  const file = path.join(dir, 'p.json');
  fs.writeFileSync(file, JSON.stringify(plan));
  const r = start('--json', ...args, file);
  assert.ok([0, 1].includes(r.status), r.stderr);
  const { findings } = JSON.parse(r.stdout);
  assert.equal(r.status, findings.length ? 1 : 0);
  return findings.map((f) => [f.task, f.rule]);
}

describe('size-check', () => {
  test('the three example plans have no finding', () => {
    const names = fs.readdirSync(PLANS);
    assert.equal(names.length, 3);
    for (const n of names) {
      const r = start(path.join(PLANS, n));
      assert.equal(r.status, 0, `${n}: ${r.stdout}${r.stderr}`);
      assert.match(r.stdout, /0 finding\(s\); advice only/);
    }
  });
  test('one-proof: none after the last implement step, or more than one', () => {
    assert.deepEqual(check('one-task', (p) => { p.tasks[0].steps = p.tasks[0].steps.filter((s) => s.kind !== 'verify'); }), [['T1', 'one-proof']]);
    assert.deepEqual(check('one-task', (p) => p.tasks[0].steps.push({ kind: 'verify', description: 'd', command: 'mvn -q verify', expected: 'e' })), [['T1', 'one-proof']]);
    assert.deepEqual(check('one-task', (p) => p.tasks[0].steps.push({ kind: 'verify', description: 'again', command: 'mvn  -q test', expected: 'e' })), [], 'the same command twice is one proof');
  });
  test('literal-path: patterns, folders, placeholders, two in one, and paths out of the project', () => {
    for (const bad of ['src/*.js', 'src/', 'src/<name>.js', 'src/...', '../x.js', '/etc/x', 'C:\\x.js', '~/x', 'a.js, b.js', 'a.js and b.js', '']) assert.deepEqual(check('one-task', (p) => p.tasks[0].files.modify.push(bad)), [['T1', 'literal-path']], bad);
    for (const good of ['Makefile', 'src/app/[id]/page.tsx', 'docs/Guida rapida.md', '.github/workflows/ci.yml', 'src\\a.cs']) assert.deepEqual(check('one-task', (p) => p.tasks[0].files.modify.push(good)), [], good);
  });
  test('too many files or steps, with limits that can be set', () => {
    const more = (n) => (p) => { p.tasks[0].files.modify = Array.from({ length: n }, (_, i) => `src/f${i}.java`); };
    assert.deepEqual(check('one-task', more(5)), []);
    assert.deepEqual(check('one-task', more(6)), [['T1', 'too-many-files']]);
    assert.deepEqual(check('one-task', more(6), '--max-files', '9'), []);
    const long = (p) => { p.tasks[0].steps = [...Array.from({ length: 10 }, () => ({ kind: 'implement', description: 'd' })), ...p.tasks[0].steps.slice(-3)]; };
    assert.deepEqual(check('one-task', long), [['T1', 'too-many-steps']]);
    assert.deepEqual(check('one-task', long, '--max-steps', '13'), []);
  });
  test('missing-order: an interface used with no wait, or a wait for nobody', () => {
    assert.deepEqual(check('in-order', (p) => { p.tasks[1].dependsOn = []; }), [['T2', 'missing-order']]);
    assert.deepEqual(check('in-order', (p) => { p.tasks[1].dependsOn.push('T9'); }), [['T2', 'missing-order']]);
    assert.deepEqual(check('in-order', (p) => { p.tasks[1].interfaces.consumes.push({ name: 'Existing', signature: 's' }); }), [], 'what no task makes is taken to exist');
  });
  test('shared-file: only between tasks that may run together, whatever the case or separator', () => {
    assert.deepEqual(check('side-by-side', (p) => p.tasks[1].files.modify.push('SRC\\parse.js')), [['T1', 'shared-file']]);
    assert.deepEqual(check('in-order', (p) => p.tasks[1].files.modify.push('app/models.py')), [], 'T2 waits for T1');
  });
  test('a wait through another task is a wait', () => {
    const chain = (p) => {
      const last = structuredClone(p.tasks[1]);
      Object.assign(last, { id: 'T3', dependsOn: ['T2'], files: { create: [], modify: [p.tasks[0].files.create[0] ?? p.tasks[0].files.modify[0]], test: [] }, interfaces: { consumes: p.tasks[0].interfaces.produces, produces: [] } });
      p.tasks.push(last);
    };
    assert.deepEqual(check('in-order', chain).filter(([id]) => id === 'T3' || id === 'T1'), []);
    assert.deepEqual(check('in-order', (p) => { chain(p); p.tasks[2].dependsOn = []; }).map(([, rule]) => rule).filter((r) => r !== 'closing-check').sort(), ['missing-order', 'shared-file']);
  });
  test('closing-check: run by a task that does not wait for the others', () => {
    const early = (p) => { p.tasks[0].steps.find((s) => s.kind === 'verify').command = 'npm test'; };
    assert.deepEqual(check('side-by-side', early), [['T1', 'closing-check']]);
    assert.deepEqual(check('side-by-side', (p) => { early(p); p.closingChecks = []; }), []);
  });
  test('a cycle does not hang, and what cannot be read is exit 2', () => {
    assert.deepEqual(check('in-order', (p) => { p.tasks[0].dependsOn = ['T2']; }), []);
    for (const text of ['{', '{"schema":"plan.v1"}', '{"schema":"plan.v2","tasks":[]}', '{"schema":"plan.v2","tasks":[{"id":"a"}]}']) {
      const file = path.join(dir, 'bad.json');
      fs.writeFileSync(file, text);
      assert.equal(start(file).status, 2, text);
    }
    for (const args of [[], ['--max-files', 'x', 'p'], ['--nope', 'p'], [path.join(dir, 'absent.json')]]) assert.equal(start(...args).status, 2, args.join(' '));
  });
  test('write-plan calls it', () => {
    assert.match(fs.readFileSync(path.join(HERE, '..', 'skills', 'write-plan', 'SKILL.md'), 'utf8'), /scripts\/size-check\.mjs" <plan\.json>/);
  });
});
