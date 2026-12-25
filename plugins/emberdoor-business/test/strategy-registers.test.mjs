/**
 * The strategy case of M119 (REQ-CONS-STRAT-021): three descriptions, each rule broken once.
 * The engine and the check of the examples belong to emberdoor-core (registers.mjs,
 * registers-shipped.test.mjs); here only what these descriptions promise is tested.
 */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const ON = '2026-12-24';
const load = (file) => JSON.parse(fs.readFileSync(new URL(`../registers/${file}`, import.meta.url), 'utf8'));
const [CASES, OPTIONS, SCORES] = ['strategy-cases.json', 'strategy-options.json', 'strategy-scores.json'].map(load);
const OTHERS = { 'strategy-cases': CASES.example, 'strategy-options': OPTIONS.example, 'strategy-scores': SCORES.example };
const agents = new Set(fs.readdirSync(new URL('../agents/', import.meta.url)).map((f) => f.replace(/\.md$/, '')));

const check = (d, rows, more = {}) => checkRows(d, rows, { on: ON, files: false, settings: { minOptions: 3 }, others: OTHERS, agents, ...more });
const rulesOf = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
/** The example rows with one of them changed. */
const change = (d, id, patch) => d.example.map((row) => (row.id === id ? { ...row, ...patch } : row));
const without = (row, ...fields) => Object.fromEntries(Object.entries(row).filter(([k]) => !fields.includes(k)));

const DECIDED = {
  ...CASES.example[0], state: 'decided', chosen: 'first-market-studios', decidedOn: '2026-12-20', why: 'They already ask to pay',
  expectedResult: '10 paying studios', measuredBy: 'the billing export', reviewOn: '2099-06-30',
};
const withChosen = { ...OTHERS, 'strategy-options': change(OPTIONS, 'first-market-studios', { outcome: 'chosen' }) };

test('the three files of one case keep every rule together', () => {
  for (const d of [CASES, OPTIONS, SCORES]) {
    const r = check(d, d.example);
    assert.equal(r.code, 0, `${d.id}: ${JSON.stringify([r.findings, r.unmeasured])}`);
  }
  assert.equal(check(CASES, [DECIDED], { others: withChosen }).code, 0);
});

test('the number of options is the one the user chose: exactly that many passes, one fewer does not', () => {
  assert.equal(check(OPTIONS, OPTIONS.example, { settings: { minOptions: 3 } }).code, 0);
  const short = check(OPTIONS, OPTIONS.example.slice(0, 2), { settings: { minOptions: 3 } });
  assert.equal(short.code, 1);
  assert.deepEqual(rulesOf(short), ['too-few-options']);
});

test('with no number chosen the check does not pass: it could not measure, and asks', () => {
  const r = check(OPTIONS, OPTIONS.example, { settings: {} });
  assert.equal(r.code, 2);
  assert.match(r.unmeasured.join(' '), /business\.strategyMinOptions/);
});

test('no rows is never clean', () => {
  for (const d of [CASES, OPTIONS, SCORES]) assert.equal(check(d, []).code, 2, d.id);
});

test('a case without exactly one "carry on as today" is a finding', () => {
  assert.deepEqual(rulesOf(check(OPTIONS, change(OPTIONS, 'first-market-same', { kind: 'change' }))), ['no-baseline-option']);
  assert.deepEqual(rulesOf(check(OPTIONS, change(OPTIONS, 'first-market-schools', { kind: 'no-change' }))), ['no-baseline-option']);
});

test('an option turned down needs its reason, and one case ends in one choice', () => {
  assert.deepEqual(rulesOf(check(OPTIONS, change(OPTIONS, 'first-market-schools', { outcome: 'rejected' }))), ['rejected-without-reason']);
  const two = OPTIONS.example.map((r) => (r.kind === 'change' ? { ...r, outcome: 'chosen' } : r));
  assert.deepEqual(rulesOf(check(OPTIONS, two)), ['two-choices']);
});

test('two options that give up the same thing are reported', () => {
  const r = check(OPTIONS, change(OPTIONS, 'first-market-schools', { stopsDoing: 'Requests that come from large companies' }));
  assert.deepEqual(rulesOf(r), ['options-not-distinct']);
});

test('a case that offers no option is a finding, unless it was set aside', () => {
  const other = { ...CASES.example[0], id: 'pricing' };
  const ask = (extra) => check(OPTIONS, OPTIONS.example, { others: { ...OTHERS, 'strategy-cases': [...CASES.example, extra] } });
  assert.deepEqual(rulesOf(ask(other)), ['case-without-options']);
  assert.equal(ask({ ...other, state: 'set-aside', why: 'No longer needed' }).code, 0);
});

test('every case names a person: nobody, a model, a role or an agent of a plugin is refused', () => {
  assert.deepEqual(rulesOf(check(CASES, [without(CASES.example[0], 'decisionOwner')])), ['missing-field']);
  assert.ok(agents.has('decision-steward'));
  for (const decisionOwner of ['decision-steward', 'Claude', 'the owner', 'agent']) {
    const r = check(CASES, [{ ...CASES.example[0], decisionOwner }]);
    assert.equal(r.code, 1, decisionOwner);
    assert.deepEqual(rulesOf(r), ['not-a-person'], decisionOwner);
  }
});

test('a decided case says what was chosen, when, why, what to expect and when to look', () => {
  for (const f of ['chosen', 'decidedOn', 'why']) {
    assert.ok(rulesOf(check(CASES, [without(DECIDED, f)], { others: withChosen })).includes('decided-without-choice'), f);
  }
  for (const f of ['expectedResult', 'measuredBy', 'reviewOn']) {
    assert.deepEqual(rulesOf(check(CASES, [without(DECIDED, f)], { others: withChosen })), ['no-review-date'], f);
  }
});

test('an option marked as chosen that no case names is a choice nobody took', () => {
  assert.deepEqual(rulesOf(check(CASES, CASES.example, { others: withChosen })), ['choice-not-recorded']);
});

test('dates: the day itself is not late, the day after is', () => {
  const open = (decideBy) => check(CASES, [{ ...CASES.example[0], decideBy }]);
  assert.equal(open(ON).code, 0);
  assert.deepEqual(rulesOf(open('2026-12-23')), ['decision-overdue']);
  const review = (reviewOn) => check(CASES, [{ ...DECIDED, reviewOn }], { others: withChosen });
  assert.equal(review(ON).code, 0);
  assert.deepEqual(rulesOf(review('2026-12-23')), ['review-overdue']);
});

test('a review leaves its outcome, and a case set aside leaves its reason', () => {
  assert.deepEqual(rulesOf(check(CASES, [{ ...DECIDED, state: 'reviewed' }], { others: withChosen })), ['reviewed-without-outcome']);
  assert.deepEqual(rulesOf(check(CASES, [{ ...CASES.example[0], state: 'set-aside' }])), ['set-aside-without-reason']);
});

test('scores come after the criteria: the same moment passes, a minute earlier does not', () => {
  const at = (scoredAt) => check(SCORES, change(SCORES, 'same-hours', { scoredAt }));
  assert.equal(at('2026-12-01T09:00:00Z').code, 0);
  assert.deepEqual(rulesOf(at('2026-12-01T08:59:00Z')), ['scored-before-criteria']);
});

test('weights add up to 100, and a criterion is the same for every option', () => {
  const r = check(SCORES, change(SCORES, 'studios-demand', { weightPercent: 30 }));
  assert.deepEqual(rulesOf(r), ['criteria-differ', 'weights-do-not-add-up']);
  assert.deepEqual(rulesOf(check(SCORES, change(SCORES, 'studios-demand', { howMeasured: 'A guess' }))), ['criteria-differ']);
});

test('each option is scored once per criterion, with something behind the score', () => {
  assert.deepEqual(rulesOf(check(SCORES, SCORES.example.filter((r) => r.option !== 'first-market-same'))), ['option-not-scored']);
  assert.deepEqual(rulesOf(check(SCORES, SCORES.example.map((r) => (r.id === 'same-hours' ? without(r, 'claim') : r)))), ['missing-field']);
  assert.ok(rulesOf(check(SCORES, [...SCORES.example, { ...SCORES.example[0], id: 'again' }])).includes('scored-twice'));
});

test('by command, in a project: 2 with no limit chosen, 1 with too few options, 0 when the rows hold', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'strategy-case-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const plugins = fileURLToPath(new URL('../../', import.meta.url));
  const dir = path.join(root, '.emberdoor', 'registers');
  fs.mkdirSync(dir, { recursive: true });
  for (const d of [CASES, OPTIONS]) fs.writeFileSync(path.join(dir, `${d.id}.json`), JSON.stringify({ register: d.id, rows: d.example }));
  const run = (limit) => {
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(limit ? { business: { strategyMinOptions: limit } } : {}));
    const bin = path.join(plugins, 'emberdoor-core', 'bin', 'emberdoor.mjs');
    return spawnSync(process.execPath, [bin, 'register', 'check', 'strategy-options', '--on', ON, '--plugins-dir', plugins], { cwd: root, encoding: 'utf8' });
  };
  assert.equal(run(null).status, 2);
  const short = run(4);
  assert.equal(short.status, 1, short.stderr);
  assert.match(short.stdout, /too-few-options/);
  assert.equal(run(3).status, 0);
});
