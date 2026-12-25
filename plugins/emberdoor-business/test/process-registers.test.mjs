/** The process map of M121 (REQ-CONS-STRAT-033): two descriptions, each rule broken once. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const ON = '2026-12-24';
const load = (file) => JSON.parse(fs.readFileSync(new URL(`../registers/${file}`, import.meta.url), 'utf8'));
const [PROCESSES, STEPS] = ['processes.json', 'process-steps.json'].map(load);
const OTHERS = { processes: PROCESSES.example, 'process-steps': STEPS.example };

const check = (d, rows, more = {}) => checkRows(d, rows, { on: ON, files: false, settings: { runbookAbove: 4 }, others: OTHERS, ...more });
const rulesOf = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
const step = (patch) => STEPS.example.map((row) => (row.id === 'invoices-hours' ? { ...row, ...patch } : row));
const processWith = (patch) => [{ ...PROCESSES.example[0], ...patch }];

test('a process and its steps keep every rule together', () => {
  for (const d of [PROCESSES, STEPS]) {
    const r = check(d, d.example);
    assert.equal(r.code, 0, `${d.id}: ${JSON.stringify([r.findings, r.unmeasured])}`);
  }
});

test('a runbook is asked above the number the user chose, not at it', () => {
  assert.equal(check(PROCESSES, processWith({ frequencyPerMonth: 4 })).code, 0);
  assert.deepEqual(rulesOf(check(PROCESSES, processWith({ frequencyPerMonth: 5 }))), ['no-runbook']);
  assert.equal(check(PROCESSES, processWith({ frequencyPerMonth: 5, runbook: 'docs/invoices.md' })).code, 0);
});

test('with no number chosen the check could not measure, and asks', () => {
  const r = check(PROCESSES, PROCESSES.example, { settings: {} });
  assert.equal(r.code, 2);
  assert.match(r.unmeasured.join(' '), /business\.processRunbookAbove/);
});

test('no rows is never clean', () => {
  for (const d of [PROCESSES, STEPS]) assert.equal(check(d, []).code, 2, d.id);
});

test('a process has a person who answers for it, and a day to look again', () => {
  assert.deepEqual(rulesOf(check(PROCESSES, processWith({ owner: 'agent' }))), ['not-a-person']);
  assert.equal(check(PROCESSES, processWith({ reviewBy: ON })).code, 0);
  assert.deepEqual(rulesOf(check(PROCESSES, processWith({ reviewBy: '2026-12-23' }))), ['review-overdue']);
});

test('a step leaves something behind', () => {
  assert.deepEqual(rulesOf(check(STEPS, step({ output: '' }))), ['step-without-output']);
});

test('a wait is named, with what shows it', () => {
  assert.deepEqual(rulesOf(check(STEPS, step({ waste: 'none', waitMinutes: 60 }))), ['wait-without-waste']);
  assert.equal(check(STEPS, step({ waste: 'none', waitMinutes: 0 })).code, 0);
  assert.deepEqual(rulesOf(check(STEPS, step({ wasteNote: '' }))), ['waste-not-described']);
});

test('a time called measured has a record, and a time has a label', () => {
  assert.deepEqual(rulesOf(check(STEPS, step({ timeBasis: 'measured' }))), ['measured-without-record']);
  assert.equal(check(STEPS, step({ timeBasis: 'measured', timeEvidence: 'docs/times.csv' })).code, 0);
  assert.deepEqual(rulesOf(check(STEPS, step({ timeBasis: undefined }))), ['missing-field']);
});

test('a step to automate has a cost', () => {
  assert.deepEqual(rulesOf(check(STEPS, step({ automation: 'candidate' }))), ['automation-uncosted']);
  assert.equal(check(STEPS, step({ automation: 'candidate', estimate: 'docs/estimate.json' })).code, 0);
});

test('steps point at real steps, in one order, and no process is left without them', () => {
  assert.deepEqual(rulesOf(check(STEPS, step({ handsTo: 'nowhere' }))), ['unknown-reference']);
  assert.deepEqual(rulesOf(check(STEPS, step({ position: 2 }))), ['same-position-twice']);
  const two = [...PROCESSES.example, { ...PROCESSES.example[0], id: 'backups' }];
  assert.deepEqual(rulesOf(check(STEPS, STEPS.example, { others: { ...OTHERS, processes: two } })), ['process-without-steps']);
});
