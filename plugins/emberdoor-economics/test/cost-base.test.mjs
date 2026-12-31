/** REQ-CONS-STRAT-029: every cost has a purpose, a decision and a currency. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { description, project } from './helpers.mjs';

const [LINE] = description('cost-lines').example;
const run = (rows) => project({ rows: rows ? { 'cost-lines': rows } : {} }).script('cost-base-lint.mjs', '--on', '2026-12-31');
const totals = (r) => r.facts;

test('totals for each class and currency, never across currencies', () => {
  const r = run([LINE, { ...LINE, id: 'l2', amount: 100, period: 'quarter' }, { ...LINE, id: 'l3', amount: 10, currency: 'USD', period: 'year' }]);
  assert.deepEqual([r.code, totals(r)], [0, ['keeps-the-lights-on  EUR  998.80 a year', 'keeps-the-lights-on  USD  10.00 a year']]);
});

test('kept with no purpose is 1; no currency, no amount or no register is 2 with no total', () => {
  assert.deepEqual(run([{ ...LINE, class: 'unclear' }]).findings.map((f) => f.rule), ['cost-lines/kept-without-purpose']);
  assert.equal(run([{ ...LINE, class: 'unclear', disposition: 'cut' }]).code, 0);
  for (const patch of [{ currency: undefined }, { currency: '€' }, { amount: '12.000 €' }]) {
    const r = run([{ ...LINE, ...patch }]);
    assert.deepEqual([r.code, totals(r)], [2, []], JSON.stringify(patch));
  }
  assert.equal(run(null).code, 2);
});
