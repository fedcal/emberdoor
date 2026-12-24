/** emberdoor-assurance registers against REQ-CONS-FIN-014, through the same command a person runs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { description, project, sha256 } from './helpers.mjs';

const requests = description('audit-requests');
const item = (n, over = {}) => ({ ...requests.example[0], id: `pbc-${n}`, item: `Document ${n}`, file: { path: `audit/${n}.txt`, sha256: sha256(`document ${n}`) }, ...over });
const ten = () => Array.from({ length: 10 }, (_, i) => item(i + 1));
const files = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`audit/${i + 1}.txt`, `document ${i + 1}`]));

test('criterion 1: ten items and nine files -> 1, and the item without a file is named', () => {
  const p = project({ rows: { 'audit-requests': ten() }, files: { ...files, 'audit/7.txt': null } });
  const r = p.check('audit-requests');
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings.map((f) => [f.id, f.rule]), [['pbc-7', 'evidence-missing']]);
});

test('criterion 1: an item marked ready with no file, or still waiting, is named too', () => {
  const rows = ten();
  rows[2] = item(3, { file: undefined });
  rows[4] = item(5, { file: undefined, state: 'waiting' });
  const r = project({ rows: { 'audit-requests': rows }, files }).check('audit-requests');
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings.map((f) => [f.id, f.rule]), [['pbc-3', 'ready-without-file'], ['pbc-5', 'still-waiting']]);
});

test('criterion 2: "not applicable" with an empty reason -> 1; with a reason and a name -> 0', () => {
  const rows = ten();
  rows[0] = item(1, { state: 'not-applicable', file: undefined, reason: '', decidedBy: 'Ada Example' });
  assert.deepEqual(project({ rows: { 'audit-requests': rows }, files }).check('audit-requests').findings.map((f) => [f.id, f.field, f.rule]), [['pbc-1', 'reason', 'set-aside-without-reason']]);
  rows[0] = { ...rows[0], reason: 'There is no such account' };
  assert.equal(project({ rows: { 'audit-requests': rows }, files }).check('audit-requests').code, 0);
});

test('criterion 6: no request list -> 2, and so does an empty or broken one', () => {
  assert.equal(project({}).check('audit-requests').code, 2);
  assert.equal(project({ rows: { 'audit-requests': [] } }).check('audit-requests').code, 2);
  assert.equal(project({ files: { '.emberdoor/registers/audit-requests.json': '{ not json' } }).check('audit-requests').code, 2);
});

test('a complete file passes, and a document changed after it was recorded does not', () => {
  assert.equal(project({ rows: { 'audit-requests': ten() }, files }).check('audit-requests').code, 0);
  const r = project({ rows: { 'audit-requests': ten() }, files: { ...files, 'audit/2.txt': 'edited later' } }).check('audit-requests');
  assert.deepEqual([r.code, r.findings[0].id, r.findings[0].rule], [1, 'pbc-2', 'evidence-changed']);
});

test('a day the examiner set: that day is not late, the next one is', () => {
  const rows = [item(1, { state: 'waiting', file: undefined, neededBy: '2026-12-24' })];
  const rules = (on) => project({ rows: { 'audit-requests': rows } }).check('audit-requests', on).findings.map((f) => f.rule);
  assert.deepEqual(rules('2026-12-24'), ['still-waiting']);
  assert.deepEqual(rules('2026-12-25'), ['still-waiting', 'needed-by-passed']);
});

test('the result carries the notices of the reserved acts it comes near', () => {
  const r = project({ rows: { 'audit-requests': ten() }, files }).check('audit-requests');
  assert.equal(r.notices.length, 2);
  assert.match(r.notices.join(' '), /not an audit opinion/);
});

const [tested] = description('control-tests').example;
const seen = { 'audit/payments-2026.csv': 'payments', 'audit/c-07-cases.csv': 'cases' };
const control = (over) => project({ rows: { 'control-tests': [{ ...tested, ...over }] }, files: seen }).check('control-tests');
const rules = (r) => r.findings.map((f) => f.rule);

test('criterion 3: a tester who owns the control -> 1, however the name is written', () => {
  assert.deepEqual([control({ tester: 'Ada Example' }).code, rules(control({ tester: ' ada  EXAMPLE' }))], [1, ['tester-owns-the-control']]);
});

test('criterion 4: a sample over the population -> 1; equal to it -> 0', () => {
  assert.deepEqual(rules(control({ sample: 49 })), ['sample-over-population']);
  assert.equal(control({ sample: 48 }).code, 0);
});

test('a result has to agree with its count, and an agent never chooses the sample', () => {
  assert.deepEqual(rules(control({ result: 'no-exception' })), ['exceptions-not-in-result']);
  assert.deepEqual(rules(control({ exceptions: 0 })), ['exception-without-count']);
  assert.deepEqual(rules(control({ result: 'no-exception', sample: 0, exceptions: 0 })), ['nothing-was-looked-at']);
  assert.deepEqual(rules(control({ exceptions: 13 })), ['exceptions-over-sample']);
  assert.deepEqual(rules(control({ result: 'not-determined', exceptions: 0, detail: undefined })), ['result-without-detail']);
  assert.deepEqual(rules(control({ periodTo: '2025-12-31' })), ['period-backwards']);
  assert.deepEqual(rules(control({ sampleChosenBy: 'Claude' })), ['not-a-person']);
  assert.equal(project({}).check('control-tests').code, 2);
});

const [unit, travel] = description('audit-units').example;
const universe = (over, on) => project({ rows: { 'audit-units': [{ ...unit, ...over }, travel] } }).check('audit-units', on);

test('criterion 5: one unit with no risk rating -> 1; the full universe -> 0; no universe -> 2', () => {
  const r = universe({ riskRating: undefined });
  assert.deepEqual([r.code, r.findings.map((f) => [f.id, f.field])], [1, [['unit-payments', 'riskRating']]]);
  assert.equal(universe({}).code, 0);
  assert.equal(project({}).check('audit-units').code, 2);
});

test('a unit is examined by someone else, on a day that has not passed, or left out by a person', () => {
  assert.deepEqual(rules(universe({ examiner: 'Ada Example' })), ['examiner-owns-the-unit']);
  assert.deepEqual(rules(universe({ plannedFor: '2026-12-23' })), ['examination-overdue']);
  assert.equal(universe({ plannedFor: '2026-12-24' }).code, 0);
  assert.deepEqual(rules(universe({ plannedFor: undefined })), ['not-in-the-plan', 'not-in-the-plan']);
  assert.deepEqual(rules(universe({ examiner: undefined })), ['planned-by-nobody']);
  assert.deepEqual(rules(universe({ examinedBefore: true })), ['last-examination-undated']);
});
