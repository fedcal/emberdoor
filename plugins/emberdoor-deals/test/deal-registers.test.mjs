/** Diligence, completion statement and value range (ROADMAP M126, REQ-CONS-FIN-032 and -034). */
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
const ON = '2026-12-31';
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** rows { register: rows[] }, files: paths that exist. Checked as the command does. */
function check(id, rows, files = [], on = ON) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reg-')));
  made.push(root);
  const put = (rel, text) => { const file = path.join(root, rel); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  put('.emberdoor/config.json', '{}');
  for (const [name, list] of Object.entries(rows)) put(`.emberdoor/registers/${name}.json`, JSON.stringify({ register: name, rows: list }));
  for (const file of files) put(file, 'x');
  return checkRegister(id, { root, on, loaded });
}
const rules = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
/** The rules a changed first example row breaks. Other registers and files are not asked about here. */
const broken = (id, change, on = ON) => rules(checkRows(d(id), [{ ...d(id).example[0], ...change }, ...d(id).example.slice(1)], { on, files: false }));

const files = (id) => d(id).example.map((r) => r.document ?? r.contract ?? r.record ?? r.workbook);

test('diligence: every question answered 0, an open one 1 and named, no register 2', () => {
  const id = 'diligence-items';
  const rows = d(id).example;
  assert.equal(check(id, { [id]: rows }, files(id)).code, 0);
  const r = check(id, { [id]: [{ ...rows[0], state: 'open' }, ...rows.slice(1)] }, files(id));
  assert.deepEqual([r.code, r.findings[0].id, rules(r)], [1, 'q-1', ['question-open']]);
  assert.equal(check(id, {}).code, 2);
  assert.equal(check(id, { [id]: [] }).code, 2, 'an empty list is not a finished examination');
});

test('diligence: a red flag has an owner and a next step, an answer a document, and no part is left out', () => {
  const id = 'diligence-items';
  assert.deepEqual(broken(id, { state: 'red-flag' }), ['red-flag-with-no-owner']);
  assert.deepEqual(broken(id, { document: undefined }), ['answer-without-document']);
  assert.deepEqual(broken(id, { state: 'not-provided', worry: 'Losses', followedUpBy: 'Ada Example', nextStep: 'Ask again' }), []);
  assert.deepEqual(rules(checkRows(d(id), d(id).example.slice(1), { on: ON, files: false })), ['no-financial-question']);
});

test('completion: a line that follows from no definition is a finding, and so are two currencies or two days', () => {
  const [line] = d('completion-lines').example;
  const defs = { 'completion-definitions': d('completion-definitions').example };
  const have = [line.record];
  const run = (...rows) => check('completion-lines', { ...defs, 'completion-lines': rows }, have);
  assert.equal(run(line).code, 0);
  const stray = run(line, { ...line, id: 'cl-2', line: 'Tax not yet due', definition: 'other-debt' });
  assert.deepEqual([stray.code, stray.findings[0].id, rules(stray)], [1, 'cl-2', ['unknown-reference']]);
  assert.deepEqual(rules(run(line, { ...line, id: 'cl-2', line: 'Cash', currency: 'USD' })), ['one-currency']);
  assert.deepEqual(rules(run(line, { ...line, id: 'cl-2', line: 'Cash', asOf: '2026-12-30' })), ['one-day']);
  assert.deepEqual(broken('completion-lines', { kind: 'adjustment' }), ['adjustment-without-reason']);
  assert.equal(check('completion-lines', { 'completion-lines': [line] }, have).code, 2, 'the definitions are missing');
});

test('value: a range passes, one figure does not, and a value others read needs a named reviewer', () => {
  const id = 'valuation-ranges';
  assert.equal(check(id, { [id]: d(id).example }, files(id)).code, 0);
  assert.deepEqual(broken(id, { high: 80000 }), ['one-figure']);
  assert.deepEqual(broken(id, { high: undefined }), ['missing-field']);
  assert.deepEqual(broken(id, { readBy: 'somebody-else' }), ['others-would-rely-on-it']);
  assert.deepEqual(broken(id, { readBy: 'somebody-else', reviewedBy: 'Ada Example' }), []);
});

test('value: each assumption has a source or a person, each key one its effect, and no range has none', () => {
  const id = 'valuation-assumptions';
  const [a] = d(id).example;
  const range = d('valuation-ranges').example;
  assert.equal(check(id, { [id]: [a], 'valuation-ranges': range }).code, 0);
  assert.deepEqual(rules(check(id, { [id]: [a], 'valuation-ranges': [...range, { ...range[0], id: 'val-2' }] })), ['range-without-assumption']);
  assert.deepEqual(broken(id, { judgedBy: undefined }), ['judged-by-nobody']);
  assert.deepEqual(broken(id, { basis: 'source' }), ['source-missing']);
  assert.deepEqual(broken(id, { sensitivity: undefined }), ['key-without-sensitivity']);
});
