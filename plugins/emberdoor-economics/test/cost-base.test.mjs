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

test('kept with no purpose, no currency or no amount is 1, no register is 2, and there is no total', () => {
  assert.deepEqual(run([{ ...LINE, class: 'unclear' }]).findings.map((f) => f.rule), ['cost-lines/kept-without-purpose']);
  assert.equal(run([{ ...LINE, class: 'unclear', disposition: 'cut' }]).code, 0);
  for (const patch of [{ currency: undefined }, { currency: '€' }, { amount: '12.000 €' }]) {
    const r = run([{ ...LINE, ...patch }]);
    assert.deepEqual([r.code, totals(r)], [1, []], JSON.stringify(patch));
  }
  assert.equal(run(null).code, 2);
});

test('an amount that can be read two ways is refused, never guessed, in a spreadsheet and in JSON', () => {
  const head = 'id,line,vendor,amount,currency,period,purpose,class,disposition,decidedBy,reviewOn';
  const file = (sep, amount) => `${head.replaceAll(',', sep)}\n${['l1', 'Hosting', 'Example', amount, 'EUR', 'year', 'The site stops', 'keeps-the-lights-on', 'keep', 'Ada Example', '2099-01-01'].join(sep)}\n`;
  const csv = (sep, amount) => project({ files: { '.emberdoor/registers/cost-lines.csv': file(sep, amount) } }).script('cost-base-lint.mjs', '--on', '2026-12-31');
  for (const amount of ['12.000', '1.500', '1.234.567']) {
    const r = csv(',', amount);
    assert.deepEqual([r.code, totals(r)], [amount === '1.234.567' ? 1 : 2, []], amount);
  }
  assert.match(csv(',', '12.000').unmeasured.join(), /12\.000/);
  assert.ok(totals(csv(',', '12000')).join().includes('12000.00 a year'));
  assert.equal(csv(',', '12000').code, 0);
  assert.ok(totals(csv(',', '12.50')).join().includes('12.50 a year'));
  assert.ok(totals(csv(';', '12000,50')).join().includes('12000.50 a year'));
  assert.equal(csv(';', '12.000,50').code, 1, 'the register reader does not take it, and says so');
  const json = `{"register":"cost-lines","rows":[${JSON.stringify(LINE).replace(/"amount":[^,]+/, '"amount": 12.000')}]}`;
  assert.equal(project({ files: { '.emberdoor/registers/cost-lines.json': json } }).script('cost-base-lint.mjs', '--on', '2026-12-31').code, 2);
});
