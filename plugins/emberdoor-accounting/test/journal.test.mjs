/** check-journal.mjs and seal-journal.mjs on the fixture test/fixtures/january (M18). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { formatAmount, parseAmount, sum } from '../lib/amount.mjs';
import { codeOf } from '../lib/books.mjs';
import { attempt } from '../lib/command.mjs';
import { fingerprint } from '../lib/journal.mjs';
import { kernelRoot } from '../lib/kernel.mjs';
import { PLUGIN, month, sealedMonth, tempDir } from './helpers.mjs';

const check = (m, ...args) => m.run('check-journal.mjs', ...args);

test('amounts are exact, whatever their size, and are never rounded', () => {
  assert.equal(parseAmount('0.10', 2) + parseAmount('0.20', 2), parseAmount('0.30', 2));
  const big = '90071992547409931.07'; // past what a JavaScript number can hold
  assert.equal(formatAmount(sum([parseAmount(big, 2), 1n]), 2), '90071992547409931.08');
  assert.equal(formatAmount(-5n, 2), '-0.05');
  assert.equal(formatAmount(12n, 0), '12');
  for (const [text, decimals] of [['1.005', 2], ['1.5', 0], ['1,50', 2], ['1.000,00', 2], ['', 2], ['1e3', 2], [1.5, 2]]) assert.equal(parseAmount(text, decimals), null, String(text));
});

test('exit 0: every entry of the month balances, 0.10 and 0.20 against 0.30 included', () => {
  const r = check(month());
  assert.equal(r.exit, 0, r.said);
  assert.match(r.report.notes[0], /3 entries in 7 lines, 3 not sealed yet/);
  assert.match(r.report.notices.join(), /not a review or a compilation report/);
});

test('exit 1: one cent off, with the entry and the difference named', () => {
  const m = month();
  m.edit('journal.csv', ',120.50,Office rent', ',120.49,Office rent');
  const r = check(m);
  assert.equal(r.exit, 1);
  assert.deepEqual(r.rules, ['does-not-balance']);
  assert.match(`${r.report.findings[0].at} ${r.report.findings[0].message}`, /entry 3 debit 120\.50, credit 120\.49, difference 0\.01 EUR/);
});

test('exit 1: too many decimals, a comma or a number instead of text is refused, not rounded', () => {
  const m = month();
  m.edit('journal.csv', '120.5,,Office', '120.505,,Office');
  assert.deepEqual(check(m).rules, ['unreadable-amount']);
  const comma = month();
  comma.edit('journal.csv', '120.5,,Office', '"120,50",,Office');
  assert.ok(check(comma).rules.includes('wrong-value'));
  const json = month();
  json.remove('journal.csv');
  const line = { entry: '1', date: '2026-01-02', kind: 'from-document', description: 'x', document: 'documents/deed.txt', preparedBy: 'Ada Example' };
  json.put('journal', [{ ...line, id: 'a', account: '1000', debit: 5 }, { ...line, id: 'b', account: '3000', credit: '5' }]);
  const r = check(json);
  assert.equal(r.exit, 1);
  assert.match(r.said, /must be text, got 5/);
});

test('exit 1: an unknown account, a document that is not there, a line on both sides', () => {
  for (const [from, to, rule] of [
    ['3-a,3,2026-01-20,from-document,5000', '3-a,3,2026-01-20,from-document,5999', 'unknown-reference'],
    ['1,1100,0.30,,Invoice 1,documents/invoice-1.txt', '1,1100,0.30,,Invoice 1,documents/gone.txt', 'evidence-missing'],
    ['5000,120.5,,', '5000,120.5,120.5,', 'debit-and-credit'],
  ]) {
    const m = month();
    m.edit('journal.csv', from.replace(/^1,/, ''), to.replace(/^1,/, ''));
    const r = check(m);
    assert.equal(r.exit, 1);
    assert.ok(r.rules.includes(rule), `${rule}: ${r.rules}`);
  }
});

test('exit 1: an entry with no document at all', () => {
  const m = month();
  m.edit('journal.csv', 'Office rent,documents/rent.txt', 'Office rent,');
  assert.match(check(m).said, /missing-field/);
});

const manual = (n, more) => [`${n}-a,${n},2026-01-25,${more},Ada Example`].flatMap((x) => [x.replace('SIDE', '5000,10.00,'), x.replace('SIDE', '1000,,10.00').replace('-a', '-b')]);

test('exit 1: a manual entry seen by nobody else, or approved by its own author in other letters', () => {
  const alone = month();
  alone.add('journal.csv', manual(4, 'manual,SIDE,Accrual,documents/rent.txt').map((l) => `${l},,`));
  assert.deepEqual(new Set(check(alone).rules), new Set(['seen-by-nobody-else']));
  const same = month();
  same.add('journal.csv', manual(4, 'manual,SIDE,Accrual,documents/rent.txt').map((l) => `${l},ada  example,`));
  assert.deepEqual(new Set(check(same).rules), new Set(['approved-by-its-author']));
  const two = month();
  two.add('journal.csv', manual(4, 'manual,SIDE,Accrual,documents/rent.txt').map((l) => `${l},Bruno Example,`));
  assert.equal(check(two).exit, 0);
});

test('a correction is a new entry that names an earlier one', () => {
  const correction = (what) => { const m = month(); m.add('journal.csv', manual(4, 'correction,SIDE,Rent was higher,documents/rent.txt').map((l) => `${l},Bruno Example,${what}`)); return check(m); };
  assert.equal(correction('3').exit, 0);
  assert.deepEqual(new Set(correction('').rules), new Set(['corrects-nothing']));
  assert.deepEqual(correction('77').rules, ['corrects-unknown']);
  assert.deepEqual(correction('4').rules, ['corrects-itself']);
});

test('exit 1: a day in no period, and periods that share a day', () => {
  const m = month();
  m.edit('journal.csv', '3-a,3,2026-01-20', '3-a,3,2026-03-20');
  m.edit('journal.csv', '3-b,3,2026-01-20', '3-b,3,2026-03-20');
  assert.deepEqual(check(m).rules, ['day-in-no-period']);
  const two = month();
  two.edit('accounting-periods.json', '"first": "2026-02-01"', '"first": "2026-01-31"');
  assert.deepEqual(check(two).rules, ['periods-overlap']);
});

test('exit 2: no journal, no currency, no decimals, an unknown option; 1 wins over 2', () => {
  const none = month();
  none.remove('journal.csv');
  assert.equal(check(none).exit, 2);
  const money = month();
  money.edit('journal.csv', '5000,120.5,,', '5999,120.5,,');
  money.config({});
  const r = check(money);
  assert.equal(r.exit, 1);
  assert.match(r.report.unmeasured.join(), /Which currency.*How many decimals/);
  assert.ok(r.rules.length, 'the findings are still printed');
  assert.equal(check(month(), '--no-such-option').exit, 2);
  assert.equal(check(month(), '--on', '2026-02-30').exit, 2);
});

test('sealing: an unchanged journal stays 0, in another order and written another way too', () => {
  const m = sealedMonth();
  assert.equal(m.rows('journal-seals').length, 3);
  assert.equal(check(m).exit, 0);
  m.edit('journal.csv', ',120.5,', ',120.50,');
  m.edit('journal.csv', '3-a,3', 'renamed,3');
  assert.equal(check(m).exit, 0, 'the same amount and another row id are not a change');
  const again = m.run('seal-journal.mjs', 'entries', '--by', 'Ada Example');
  assert.equal(again.exit, 0);
  assert.equal(m.rows('journal-seals').length, 3, 'nothing is sealed twice');
});

test('exit 1: a sealed entry that was edited or removed is named', () => {
  for (const [from, to] of [['Office rent,documents/rent.txt,Ada Example,,\n3-b', 'Other rent,documents/rent.txt,Ada Example,,\n3-b'], [',5000,120.5,', ',5000,120.51,']]) {
    const m = sealedMonth();
    m.edit('journal.csv', from, to);
    const r = check(m);
    assert.equal(r.exit, 1);
    assert.deepEqual(r.report.findings.filter((f) => f.rule === 'sealed-entry-changed').map((f) => f.at), ['entry 3']);
  }
  const gone = sealedMonth();
  gone.edit('journal.csv', /2-a[^]*2-c[^\n]*\n/.exec(fs.readFileSync(path.join(gone.root, '.emberdoor/registers/journal.csv'), 'utf8'))[0], '');
  assert.deepEqual(check(gone).rules, ['sealed-entry-gone']);
});

test('a register emptied to its last row hides nothing: what was sealed is gone; a register that is not there says only that', () => {
  const file = (m, name) => path.join(m.root, '.emberdoor/registers', name);
  const emptied = sealedMonth();
  fs.writeFileSync(file(emptied, 'journal.csv'), `${fs.readFileSync(file(emptied, 'journal.csv'), 'utf8').split('\n')[0]}\n`);
  const r = check(emptied);
  assert.equal(r.exit, 1, r.said);
  assert.ok(r.rules.length > 0 && r.rules.every((rule) => rule === 'sealed-entry-gone'), r.said);
  assert.match(r.said, /has no rows/);
  const periods = sealedMonth();
  assert.equal(periods.run('seal-journal.mjs', 'close', '2026-01', '--by', 'Ada Example').exit, 0);
  fs.writeFileSync(file(periods, 'accounting-periods.json'), JSON.stringify({ register: 'accounting-periods', rows: [] }));
  assert.deepEqual([check(periods).exit, [...new Set(check(periods).rules)]], [1, ['closed-period-gone']], check(periods).said);
  for (const damage of [(m) => m.remove('journal.csv'), (m) => fs.writeFileSync(file(m, 'journal.csv'), '"')]) {
    const m = sealedMonth();
    damage(m);
    assert.deepEqual([check(m).exit, check(m).rules], [2, []], check(m).said);
  }
});

test('exit 1: a seal taken out breaks the chain; seals written again are seen with the one kept elsewhere', () => {
  const m = sealedMonth();
  const seals = m.rows('journal-seals');
  m.put('journal-seals', [seals[0], seals[2]]);
  assert.deepEqual(check(m).rules, ['broken-chain']);
  const kept = seals.at(-1).sha256;
  const other = sealedMonth();
  assert.equal(check(other, '--kept-seal', kept).exit, 0);
  assert.equal(check(other, '--kept-seal', ` ${kept.toUpperCase()}`).exit, 0, 'capital letters are the same fingerprint');
  other.edit('journal.csv', 'Stickers', 'Badges');
  other.remove('journal-seals.json');
  assert.equal(other.run('seal-journal.mjs', 'entries', '--by', 'Ada Example').exit, 0);
  assert.equal(check(other).exit, 0, 'inside the files nothing shows it');
  assert.deepEqual(check(other, '--kept-seal', kept).rules, ['kept-seal-missing']);
});

test('a known limit: without its last seal a closed period looks open, and only the kept seal shows it', () => {
  const m = sealedMonth();
  const all = m.rows('journal-seals');
  m.put('journal-seals', all.slice(0, -1));
  assert.equal(check(m).exit, 0);
  assert.deepEqual(check(m, '--kept-seal', all.at(-1).sha256).rules, ['kept-seal-missing']);
});

test('a script that breaks answers 2: a kernel of another version, a folder in place of a file, a full disk', () => {
  const dir = tempDir();
  const own = path.join(dir, 'emberdoor-accounting', '0.3.4');
  fs.cpSync(PLUGIN, own, { recursive: true });
  const lib = path.join(dir, 'emberdoor-core', '0.3.4', 'lib');
  fs.mkdirSync(lib, { recursive: true });
  fs.writeFileSync(path.join(lib, 'registers.mjs'), 'export const nothing = 1;\n');
  const r = spawnSync(process.execPath, [path.join(own, 'scripts', 'check-journal.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stdout, /does not fit this version/);
  const m = month();
  fs.mkdirSync(path.join(m.root, '.emberdoor', 'registers', 'journal-seals.json')); // a folder where the file goes
  assert.equal(m.run('seal-journal.mjs', 'entries', '--by', 'Ada Example').exit, 2);
  const broken = attempt(() => { throw new Error('disk full'); }, {});
  assert.equal(codeOf(broken), 2);
  assert.match(broken.unmeasured.join(), /disk full/);
});

test('nothing is sealed when the journal has a finding, and a person must decide', () => {
  const m = month();
  m.edit('journal.csv', ',120.50,Office rent', ',120.49,Office rent');
  assert.equal(m.run('seal-journal.mjs', 'entries', '--by', 'Ada Example').exit, 1);
  assert.equal(m.has('journal-seals.json'), false);
  const clean = month();
  assert.equal(clean.run('seal-journal.mjs', 'entries', '--by', 'Claude').exit, 2);
  assert.equal(clean.run('seal-journal.mjs', 'entries').exit, 2);
  assert.equal(clean.run('seal-journal.mjs', 'open', '2026-01', '--by', 'Ada Example').exit, 2, 'no command opens a period');
  assert.equal(clean.has('journal-seals.json'), false);
});

test('the form of a seal is fixed: changing it would break every seal people already have', () => {
  assert.equal(fingerprint('start', 'period', ['2026-01', '2026-01-01', '2026-01-31']), 'd8044278c569cb004519f237700e863a00670ed197f08eb27ca9489d88c08f36');
  assert.equal(sealedMonth().rows('journal-seals')[0].sha256, '8e6186089aee1b0754783e74ed7d0d49dbe7653e7a10d2f8aaf20582cb319005');
});

test('the kernel is found in a checkout and in the cache of an installation, newest version first', () => {
  const dir = tempDir();
  const own = path.join(dir, 'emberdoor-accounting', '0.3.4');
  const put = (v) => { const lib = path.join(dir, 'emberdoor-core', v, 'lib'); fs.mkdirSync(lib, { recursive: true }); fs.writeFileSync(path.join(lib, 'registers.mjs'), ''); };
  fs.mkdirSync(own, { recursive: true });
  assert.equal(kernelRoot(own), null);
  put('0.3.9');
  put('0.3.10');
  assert.equal(kernelRoot(own), path.join(own, '..', '..', 'emberdoor-core', '0.3.10'));
  assert.ok(kernelRoot());
});
