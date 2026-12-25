/** The landscape and debt registers (ROADMAP M115). */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRegister, checkRows, loadDescriptions } from '../../emberdoor-core/lib/registers.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const loaded = loadDescriptions({ pluginsDir: PLUGINS, enabled: null });
const d = (id) => loaded.registers.get(id).d;
const on = '2026-12-24';
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** A project that holds the given files. Objects are written as JSON. */
function project(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reg-'));
  made.push(root);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
const kept = (register, rows) => ({ [`.emberdoor/registers/${register}.json`]: { register, rows } });
const rulesOf = (result) => [...new Set(result.findings.map((f) => f.rule))].sort();
/** The first example row with some fields changed; a value of undefined removes the field. */
const row = (id, change = {}) => JSON.parse(JSON.stringify({ ...d(id).example[0], ...change }));
const files = { 'src/orders/retry.js': 'x', 'docs/adr/0001-shop.md': 'x', Dockerfile: 'x' };
const config = { '.emberdoor/config.json': { architecture: { deployableUnits: ['**/Dockerfile'] } } };

test('both registers answer 2 when the project keeps no file', () => {
  for (const id of ['tech-debt', 'landscape']) assert.equal(checkRegister(id, { root: project(), loaded, on }).code, 2, id);
});

test('a filled project is clean', () => {
  const root = project({ ...files, ...config, ...kept('tech-debt', d('tech-debt').example), ...kept('landscape', d('landscape').example) });
  for (const id of ['tech-debt', 'landscape']) {
    const r = checkRegister(id, { root, loaded, on });
    assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []], id);
  }
});

test('an entry past its review date is a finding that says how late (REQ-CONS-TECH-002, -003)', () => {
  for (const id of ['tech-debt', 'landscape']) {
    const root = project({ ...files, ...config, ...kept(id, [row(id, { reviewBy: '2026-12-20' })]) });
    const r = checkRegister(id, { root, loaded, on });
    assert.equal(r.code, 1, id);
    assert.deepEqual(rulesOf(r), ['review-overdue']);
    assert.match(r.findings[0].message, /4 days ago/);
  }
});

test('evidence that is absent or deleted is a finding', () => {
  for (const id of ['tech-debt', 'landscape']) {
    const gone = checkRegister(id, { root: project({ Dockerfile: 'x', ...config, ...kept(id, [row(id)]) }), loaded, on });
    assert.ok(rulesOf(gone).includes('evidence-missing'), id);
    const empty = checkRegister(id, { root: project({ ...files, ...config, ...kept(id, [row(id, { evidence: undefined })]) }), loaded, on });
    assert.deepEqual(rulesOf(empty), ['missing-field'], id);
  }
});

test('an interface to a system that is not listed names both ends', () => {
  const root = project({ ...files, ...config, ...kept('landscape', [row('landscape', { interfaces: ['billing'] })]) });
  const r = checkRegister('landscape', { root, loaded, on });
  assert.equal(r.code, 1);
  assert.equal(r.findings[0].id, 'shop');
  assert.match(r.findings[0].message, /billing/);
});

test('a deployed unit no row names is listed; no detectable unit, or no globs, is 2', () => {
  const extra = checkRegister('landscape', { root: project({ ...files, ...config, 'worker/Dockerfile': 'x', ...kept('landscape', [row('landscape')]) }), loaded, on });
  assert.equal(extra.code, 1);
  assert.match(extra.findings[0].message, /worker\/Dockerfile/);
  const none = checkRegister('landscape', { root: project({ 'docs/adr/0001-shop.md': 'x', ...config, ...kept('landscape', [row('landscape', { units: undefined })]) }), loaded, on });
  assert.equal(none.code, 2);
  const unset = checkRegister('landscape', { root: project({ ...files, ...kept('landscape', [row('landscape')]) }), loaded, on });
  assert.equal(unset.code, 2);
});

test('keeping a system on something out of support, or a date with no source, is a finding', () => {
  const r = checkRows(d('landscape'), [row('landscape', { supportEnds: '2026-01-01' })], { on, files: false, settings: { deployableUnits: ['x'] } });
  assert.deepEqual(rulesOf(r), ['kept-past-support', 'support-date-without-source']);
});

test('accepted debt needs the person who accepted it', () => {
  const r = checkRows(d('tech-debt'), [row('tech-debt', { state: 'accepted' })], { on, files: false });
  assert.deepEqual(rulesOf(r), ['accepted-by-nobody']);
});
