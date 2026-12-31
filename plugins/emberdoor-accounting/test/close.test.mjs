/** check-close.mjs, the closing of a period and check-invoice-intents.mjs on test/fixtures/january (M18). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { PLUGIN, month, sealedMonth } from './helpers.mjs';

const check = (m, ...args) => m.run('check-close.mjs', '2026-01', ...args);
const close = (m, period = '2026-01') => m.run('seal-journal.mjs', 'close', period, '--by', 'Ada Example');

test('exit 0: a sealed month that ties out and is reconciled', () => {
  const r = check(sealedMonth());
  assert.equal(r.exit, 0, r.said);
  assert.match(r.report.notes[0], /5 accounts with entries, in EUR/);
});

test('exit 1: the trial balance is one cent off, misses an account, or does not balance', () => {
  const m = sealedMonth();
  m.edit('trial-balance.csv', '4879.50', '4879.51');
  const r = check(m);
  assert.equal(r.exit, 1);
  assert.deepEqual(r.rules, ['trial-balance-does-not-balance', 'does-not-tie']);
  assert.match(r.said, /the journal gives 4879\.50 debit, the trial balance 4879\.51 debit/);
  const missing = sealedMonth();
  missing.edit('trial-balance.csv', 'jan-1100,2026-01,1100,0.30,\n', '');
  assert.ok(check(missing).rules.includes('not-in-the-trial-balance'));
});

test('exit 1: an open account with entries and no reconciliation; an account with no entry needs none', () => {
  const m = sealedMonth();
  m.put('account-reconciliations', m.rows('account-reconciliations').filter((r) => r.account !== '1100'));
  const r = check(m);
  assert.equal(r.exit, 1);
  assert.deepEqual(r.report.findings.map((f) => `${f.at} ${f.rule}`), ['account 1100 not-reconciled']);
});

test('the accepted difference comes from the person: at the limit 0, one cent above 1, not chosen 2', () => {
  const off = () => { const m = sealedMonth(); m.edit('account-reconciliations.json', '"openItems": "-120.50"', '"openItems": "-120.45"'); return m; };
  const limit = (reconciliation) => ({ accounting: { currency: 'EUR', decimals: 2, tolerances: { reconciliation } } });
  const at = off();
  at.config(limit('0.05'));
  assert.equal(check(at).exit, 0);
  const above = off();
  above.config(limit('0.04'));
  assert.deepEqual(check(above).rules, ['unexplained-difference']);
  for (const value of [undefined, 'little', '-1']) {
    const none = sealedMonth();
    none.config(limit(value));
    const r = check(none);
    assert.equal(r.exit, 2, String(value));
    assert.match(r.report.unmeasured.join(), /Which unexplained difference do you accept/);
  }
});

test('exit 1: a statement of another day, and open items nobody listed', () => {
  const m = sealedMonth();
  m.edit('account-reconciliations.json', '"balanceOn": "2026-01-31"', '"balanceOn": "2026-01-30"');
  m.edit('account-reconciliations.json', '"openItemsList": "documents/open-items.txt", ', '');
  assert.deepEqual(new Set(check(m).rules), new Set(['open-items-without-list', 'balance-of-another-day']));
});

test('exit 2: no trial balance, no row for the period, no reconciliations, an unknown period', () => {
  const none = sealedMonth();
  none.remove('trial-balance.csv');
  assert.equal(check(none).exit, 2);
  const other = sealedMonth();
  other.edit('trial-balance.csv', /[^]*/.exec(fs.readFileSync(path.join(other.root, '.emberdoor/registers/trial-balance.csv'), 'utf8'))[0], 'id,period,account,debit,credit\nfeb,2026-02,1000,0,\n');
  assert.match(check(other).report.unmeasured.join(), /no row for 2026-01/);
  const unreconciled = sealedMonth();
  unreconciled.remove('account-reconciliations.json');
  const r = check(unreconciled);
  assert.equal(r.exit, 2);
  assert.match(r.report.unmeasured.join(), /account-reconciliations/);
  assert.doesNotMatch(r.report.unmeasured.join(), /stopped|cannot read|undefined/i);
  assert.deepEqual(r.rules, []);
  assert.equal(sealedMonth().run('check-close.mjs', '2027-01').exit, 2);
});

test('with no reconciliations, or an empty register of them, what the trial balance shows is still found', () => {
  const empty = JSON.stringify({ register: 'account-reconciliations', rows: [] });
  for (const change of [(m) => m.remove('account-reconciliations.json'), (m) => fs.writeFileSync(path.join(m.root, '.emberdoor/registers/account-reconciliations.json'), empty)]) {
    const m = sealedMonth();
    change(m);
    m.edit('trial-balance.csv', /[^]*/.exec(fs.readFileSync(path.join(m.root, '.emberdoor/registers/trial-balance.csv'), 'utf8'))[0], 'id,period,account,debit,credit\njan,2026-01,9999,5,\n');
    const r = check(m);
    assert.equal(r.exit, 1);
    assert.ok(r.rules.includes('trial-balance-does-not-balance'), r.rules.join());
    assert.match(r.report.unmeasured.join(), /account-reconciliations/);
  }
});

test('periods that nobody could read make no entry a finding', () => {
  for (const change of [(m) => m.remove('accounting-periods.json'), (m) => fs.writeFileSync(path.join(m.root, '.emberdoor/registers/accounting-periods.json'), '{')]) {
    for (const command of [['check-journal.mjs'], ['check-close.mjs', '2026-01'], ['seal-journal.mjs', 'entries', '--by', 'Ada Rossi']]) {
      const m = sealedMonth();
      change(m);
      const r = m.run(...command);
      assert.equal(r.exit, 2, command.join(' '));
      assert.deepEqual(r.rules, [], command.join(' '));
      assert.match(r.report.unmeasured.join(), /accounting-periods/);
    }
  }
  const both = sealedMonth();
  both.remove('accounting-periods.json');
  both.edit('journal.csv', ',120.50,Office rent', ',120.49,Office rent');
  assert.equal(both.run('check-journal.mjs').exit, 1, 'a finding of the journal itself still counts');
});

test('the journal comes first: with a finding there, nothing else is compared', () => {
  const m = month();
  m.edit('journal.csv', ',120.50,Office rent', ',120.49,Office rent');
  m.remove('trial-balance.csv');
  const r = check(m);
  assert.equal(r.exit, 1);
  assert.deepEqual(r.rules, ['does-not-balance']);
  assert.match(r.report.notes.join(), /nothing else was compared/);
});

test('exit 1: not sealed, not over yet, or an earlier period still open', () => {
  assert.deepEqual(new Set(check(month()).rules), new Set(['not-sealed']));
  const running = sealedMonth();
  running.put('accounting-periods', [{ id: '2026-01', first: '2026-01-01', last: '2099-12-31' }]);
  assert.ok(check(running).rules.includes('not-over-yet'));
  assert.ok(sealedMonth().run('check-close.mjs', '2026-02').rules.includes('earlier-period-open'));
});

test('a closed period: closing again changes nothing, a late entry and a moved date are found', () => {
  const m = sealedMonth();
  assert.equal(close(m).exit, 0);
  assert.equal(m.rows('journal-seals').length, 4);
  assert.match(close(m).report.notes.join(), /already closed/);
  assert.equal(m.rows('journal-seals').length, 4);
  assert.equal(m.run('check-journal.mjs').exit, 0);

  const late = ['4-a,4,2026-01-31,from-document,5000,1.00,,Late,documents/rent.txt,Ada Example,,', '4-b,4,2026-01-31,from-document,1000,,1.00,Late,documents/rent.txt,Ada Example,,'];
  m.add('journal.csv', late);
  const r = m.run('check-journal.mjs');
  assert.equal(r.exit, 1);
  assert.deepEqual(r.report.findings.map((f) => `${f.at} ${f.rule}`), ['entry 4 inside-a-closed-period']);
  assert.equal(m.run('seal-journal.mjs', 'entries', '--by', 'Ada Example').exit, 1, 'it cannot be sealed in');

  m.edit('journal.csv', late.join('\n'), late.join('\n').replaceAll('2026-01-31', '2026-02-01'));
  assert.equal(m.run('check-journal.mjs').exit, 0, 'in the open period it is welcome');
  m.edit('accounting-periods.json', '"last": "2026-01-31"', '"last": "2026-01-30"');
  assert.deepEqual(m.run('check-journal.mjs').rules, ['closed-period-changed']);
});

test('nothing is closed when a check does not answer 0', () => {
  const m = sealedMonth();
  m.edit('trial-balance.csv', '4879.50', '4879.51');
  assert.equal(close(m).exit, 1);
  m.remove('trial-balance.csv');
  assert.equal(close(m).exit, 2);
  assert.equal(m.rows('journal-seals').length, 3);
});

const intents = (m) => m.run('check-invoice-intents.mjs');

test('invoice intents: 0 when net and tax make the total, 1 when not or when a rate has no source, 2 with no file', () => {
  assert.equal(intents(month()).exit, 0);
  const wrong = month();
  wrong.edit('invoice-intents.json', '"total": "0.30"', '"total": "0.31"');
  assert.deepEqual(intents(wrong).rules, ['total-does-not-add-up']);
  const rate = month();
  rate.edit('invoice-intents.json', '"net":', '"taxRate": "200", "net":');
  assert.deepEqual(intents(rate).rules, ['rate-without-source']);
  const twice = month();
  twice.put('invoice-intents', [...twice.rows('invoice-intents'), { ...twice.rows('invoice-intents')[0], id: 'again', customer: 'Another Buyer' }]);
  assert.deepEqual(new Set(intents(twice).rules), new Set(['one-number-two-invoices', 'same-number-twice']));
  const none = month();
  none.remove('invoice-intents.json');
  assert.equal(intents(none).exit, 2);
});

test('no script holds a rate, a share or a threshold', () => {
  const dirs = ['scripts', 'lib'].map((d) => path.join(PLUGIN, d));
  const hits = dirs.flatMap((d) => fs.readdirSync(d).map((f) => path.join(d, f)))
    .filter((f) => f.includes(`${path.sep}scripts${path.sep}`))
    .flatMap((f) => fs.readFileSync(f, 'utf8').match(/\b(0\.[0-9]+|[0-9]+%)/g) ?? []);
  assert.deepEqual(hits, []);
});

const SOURCE = { title: 'Letter of the adviser', path: 'documents/deed.txt', checkedOn: '2026-01-02' };
const twoRows = (one, two) => {
  const m = month();
  const [row] = m.rows('invoice-intents');
  m.put('invoice-intents', [{ ...row, ...one }, { ...row, id: 'again', description: 'A different sale', ...two }]);
  return intents(m);
};

test('two rows with one number are found, with or without a series and a rate, and each is reported once', () => {
  const rate = (taxRate) => ({ taxRate, taxRateSource: SOURCE });
  for (const [label, one, two] of [
    ['no series, no rate', {}, {}],
    ['a series, no rate', { series: 'A' }, { series: 'A' }],
    ['no series, a rate', rate('200'), rate('200')],
    ['a series and a rate', { series: 'A', ...rate('200') }, { series: 'A', ...rate('200') }],
    ['one rate in two spellings', { series: 'A', ...rate('200') }, { series: 'A', ...rate('200.00') }],
    ['spaces around the number', {}, { number: ' 2026-1 ' }],
    ['a character nobody sees', {}, { number: '2026\u200b-1' }],
    ['a character nobody sees, with a series and a rate', { series: 'A', ...rate('200') }, { series: 'A', number: '2026-1\u2060', ...rate('200') }],
  ]) {
    const r = twoRows(one, two);
    assert.equal(r.exit, 1, label);
    assert.deepEqual(r.rules, ['same-number-twice'], label);
  }
  assert.equal(twoRows(rate('200'), rate('100')).exit, 0, 'one invoice with two rates has two rows');
  assert.equal(twoRows({ series: 'A' }, { series: 'B' }).exit, 0);
});

test('an amount of nothing is nothing however it is written', () => {
  for (const tax of ['0.00', '-0.00', '00', '-0']) assert.deepEqual(twoRows({ tax, total: '0.10' }, { number: '2026-2' }).rules, ['no-tax-without-reason'], tax);
});
