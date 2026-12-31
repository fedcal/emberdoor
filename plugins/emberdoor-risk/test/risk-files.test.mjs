/** Programme file, investigation file and assumptions (ROADMAP M125, REQ-CONS-FIN-029, -035, -038). */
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

test('a screening rule with no passed test is named: 1; with one: 0; with no register: 2', () => {
  const [rule] = d('financial-crime-rules').example;
  const other = { 'obligation-controls': d('obligation-controls').example };
  const files = [rule.code, rule.test];
  assert.equal(check('financial-crime-rules', { ...other, 'financial-crime-rules': [rule] }, files).code, 0);
  const twelfth = { ...rule, id: 'scr-12', rule: 'Hold a payment above the limit', test: undefined, testResult: undefined, testedOn: undefined };
  const r = check('financial-crime-rules', { ...other, 'financial-crime-rules': [rule, twelfth] }, files);
  assert.deepEqual([r.code, [...new Set(r.findings.map((f) => f.id))], rules(r)], [1, ['scr-12'], ['rule-without-test']]);
  assert.equal(check('financial-crime-rules', other).code, 2);
  assert.deepEqual(rules(check('financial-crime-rules', { ...other, 'financial-crime-rules': [{ ...rule, obligation: 'none' }] }, files)), ['unknown-reference']);
});

test('a failed test, a rule switched off by nobody and a passed review day are findings', () => {
  assert.deepEqual(broken('financial-crime-rules', { testResult: 'failed' }), ['test-not-passed']);
  assert.deepEqual(broken('financial-crime-rules', { state: 'switched-off' }), ['switched-off-by-nobody']);
  assert.deepEqual(broken('financial-crime-rules', { reviewBy: '2026-12-30' }), ['review-passed']);
  assert.deepEqual(broken('financial-crime-rules', { reviewBy: ON }), []);
});

test('a finding with no evidence, no attempt to refute it or no person behind it is a finding of the check', () => {
  const id = 'investigation-findings';
  assert.deepEqual(broken(id, {}), []);
  assert.deepEqual(broken(id, { evidenceIds: undefined }), ['finding-without-evidence']);
  assert.deepEqual(broken(id, { refutation: undefined }), ['not-tried-to-refute']);
  assert.deepEqual(broken(id, { concludedBy: undefined }), ['concluded-by-nobody']);
  assert.equal(check(id, { [id]: d(id).example }).code, 0);
  assert.equal(check(id, {}).code, 2);
});

test('personal data in an investigation are flagged before anybody outside reads them', () => {
  const id = 'investigation-findings';
  assert.deepEqual(broken(id, { personalData: 'present' }), [], 'kept inside');
  assert.deepEqual(broken(id, { personalData: 'present', shownTo: ['The bank'] }), ['personal-data-leaves']);
  assert.deepEqual(broken(id, { personalData: 'present', shownTo: ['The bank'], releasedBy: 'Ada Example', notes: 'Asked by the bank in writing' }), []);
});

test('an assumption with nobody behind it: 1; its review day today: 0, one day earlier: 1; no register: 2', () => {
  const id = 'model-assumptions';
  assert.equal(check(id, { [id]: d(id).example }).code, 0);
  assert.deepEqual(broken(id, { judgedBy: undefined }), ['judged-by-nobody']);
  assert.deepEqual(broken(id, { basis: 'published' }), ['published-without-source']);
  assert.deepEqual(broken(id, { basis: 'table', source: { title: 'x', url: 'https://example.com/t', checkedOn: '2026-12-01' } }), ['table-without-edition']);
  assert.deepEqual(broken(id, { reviewBy: ON }), []);
  assert.deepEqual(broken(id, { reviewBy: '2026-12-30' }), ['review-passed']);
  const [a] = d(id).example;
  assert.deepEqual(rules(check(id, { [id]: [a, { ...a, id: 'as-2', value: '4' }] })), ['one-value']);
  assert.equal(check(id, {}).code, 2);
});
