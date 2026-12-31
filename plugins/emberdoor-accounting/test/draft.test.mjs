/** REQ-CONS-FIN-017: the steps of a close, a draft that ties to the trial balance, and pointers to a framework. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { month } from './helpers.mjs';

const step = (n, state) => ({ id: `s${n}`, period: '2026-01', step: String(n), title: `Step ${n}`, owner: 'Ada Example', state, ...(state === 'done' ? { evidence: 'documents/rent.txt' } : {}) });
function steps(...states) {
  const m = month();
  m.put('close-checklist', states.map((s, i) => step(i + 1, s)));
  return m.run('close-checklist-check.mjs', '2026-01');
}

const BALANCES = [['1000', { debit: '4200.00' }], ['3000', { credit: '5000.00' }], ['5000', { debit: '800.00' }]];
const LINES = [
  { id: 'cash', period: '2026-01', statement: 'balance-sheet', line: 'Cash', accounts: ['1000'], side: 'debit', amount: '4200.00' },
  { id: 'capital', period: '2026-01', statement: 'balance-sheet', line: 'Capital', accounts: ['3000'], side: 'credit', amount: '5000.00' },
  { id: 'costs', period: '2026-01', statement: 'profit-and-loss', line: 'Costs', accounts: ['5000'], side: 'debit', amount: '800.00' },
];
function draft(lines = LINES, statements = '1.00', period = '2026-01') {
  const m = month();
  m.config({ accounting: { currency: 'EUR', decimals: 2, tolerances: { reconciliation: '0', ...(statements === null ? {} : { statements }) } } });
  m.remove('trial-balance.csv');
  m.put('trial-balance', BALANCES.map(([account, side]) => ({ id: account, period: '2026-01', account, ...side })));
  m.put('statement-lines', lines);
  return m.run('statements-tie-check.mjs', period);
}
const amount = (value) => LINES.map((l) => (l.id === 'cash' ? { ...l, amount: value } : l));

const POLICY = { id: 'tools', topic: 'Small tools', choice: 'We book them as a cost', framework: 'Example framework 1', paragraph: '12', source: { title: 'Example framework 1', url: 'https://example.org/1', checkedOn: '2026-01-02' }, rejected: 'Spreading them', decidedBy: 'Ada Example', decidedOn: '2026-01-02' };
const text = (n) => Array.from({ length: n }, () => 'word').join(' ');
function policy(more) {
  const m = month();
  m.put('accounting-policies', [{ ...POLICY, ...more }]);
  return m.run('policy-pointer-check.mjs');
}

test('steps done in order: 0, and the open ones are counted', () => {
  const r = steps('done', 'done', 'open', 'open');
  assert.equal(r.exit, 0, r.said);
  assert.match(r.said, /4 steps, 2 still open/);
});

test('step 4 done and step 3 open: 1, and step 3 is named', () => {
  const r = steps('done', 'done', 'open', 'done');
  assert.equal(r.exit, 1);
  assert.deepEqual(r.report.findings.map((f) => f.at), ['step 3']);
});

test('no checklist, or none for the period: 2', () => {
  assert.equal(month().run('close-checklist-check.mjs', '2026-01').exit, 2);
  const m = month();
  m.put('close-checklist', [step(1, 'done')]);
  assert.equal(m.run('close-checklist-check.mjs', '2026-02').exit, 2);
});

test('every account on one line, with its sum: 0', () => {
  const r = draft();
  assert.equal(r.exit, 0, r.said);
  assert.match(r.said, /not financial statements/);
});

test('an account on no line, or on two: 1, and the account is named', () => {
  const loose = draft(LINES.slice(0, 2));
  assert.deepEqual([loose.exit, loose.rules, loose.report.findings[0].at], [1, ['on-no-line'], 'account 5000']);
  assert.ok(draft([...LINES, { ...LINES[2], id: 'again', line: 'Rent' }]).rules.includes('on-two-lines'));
});

test('a difference at the limit: 0; one cent above: 1', () => {
  assert.equal(draft(amount('4201.00')).exit, 0);
  assert.equal(draft(amount('4199.00')).exit, 0);
  assert.deepEqual(draft(amount('4201.01')).rules, ['does-not-tie']);
});

test('no limit chosen, no draft for the period: 2', () => {
  assert.equal(draft(LINES, null).exit, 2);
  assert.equal(draft(LINES, 'a little').exit, 2);
  assert.equal(draft(LINES, '1.00', '2026-02').exit, 2);
});

test('an account that is not in the trial balance is named', () => {
  assert.ok(draft([...LINES, { ...LINES[2], id: 'x', line: 'Sales', accounts: ['4000'] }]).rules.includes('not-in-trial-balance'));
});

test('a choice with its pointer: 0; 25 quoted words pass and 26 do not, in every field', () => {
  assert.equal(policy({}).exit, 0);
  assert.equal(policy({ quotation: text(25) }).exit, 0);
  assert.deepEqual(policy({ quotation: text(26) }).rules, ['quoted-too-much']);
  assert.deepEqual(policy({ choice: `We follow \u201c${text(26)}\u201d` }).rules, ['quoted-too-much']);
});

test('a choice with no paragraph, no dated source or nobody who decided: 1; no register: 2', () => {
  for (const key of ['paragraph', 'framework', 'source', 'decidedBy']) assert.equal(policy({ [key]: undefined }).exit, 1, key);
  assert.equal(month().run('policy-pointer-check.mjs').exit, 2);
});
