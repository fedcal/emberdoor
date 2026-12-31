/** The technology roadmap register (ROADMAP M115, REQ-CONS-TECH-001). */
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
const ID = 'technology-roadmap';
const files = { 'docs/adr/0002-runtime.md': 'x' };
const run = (rows, more = files) => checkRegister(ID, { root: project({ ...more, ...kept(ID, rows) }), loaded, on });

test('no file is 2, a filled one is 0', () => {
  assert.equal(checkRegister(ID, { root: project(), loaded, on }).code, 2);
  assert.equal(run(d(ID).example).code, 0);
});

test('an entry past its review date, or whose decision is gone, is a finding', () => {
  assert.deepEqual(rulesOf(run([row(ID, { reviewBy: '2026-12-01' })])), ['review-overdue']);
  assert.deepEqual(rulesOf(run(d(ID).example, {})), ['evidence-missing']);
});

test('a lifecycle date without a source and its day is a finding', () => {
  assert.deepEqual(rulesOf(run([row(ID, { supportEnds: '2027-04-30' })])), ['support-date-without-source']);
  const undated = { title: 'Release page', url: 'https://example.com/releases' };
  assert.deepEqual(rulesOf(run([row(ID, { supportEnds: '2027-04-30', supportSource: undated })])), ['source-undated']);
});

test('the stance and the month have one form, and a technology one row', () => {
  assert.equal(run([row(ID, { stance: 'maybe' })]).code, 1);
  assert.equal(run([row(ID, { month: 'March' })]).code, 1);
  assert.deepEqual(rulesOf(run([row(ID), row(ID, { id: 'again' })])), ['one-entry-per-technology']);
});
