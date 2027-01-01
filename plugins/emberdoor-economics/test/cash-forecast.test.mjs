/** REQ-CONS-FIN-020: the weekly cash forecast, its check, and the creditor register. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { openingBalance } from '../lib/bank-export.mjs';
import { addMonths, bankAmount, fromMinor, readDay, toMinor } from '../lib/money.mjs';
import { planProblems } from '../lib/cash-forecast.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { runCheck } from '../../emberdoor-core/lib/checks.mjs';
import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(PLUGIN, 'test', 'fixtures', 'thirteen-weeks');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cash-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const PLAN = '.emberdoor/economics/cash-plan.json';
const FORECAST = '.emberdoor/economics/cash-forecast.json';
/** A fresh copy of the fixture; `edit` changes one JSON file of it. */
function project() {
  const root = path.join(tmp, `p${n += 1}`);
  fs.cpSync(FIXTURE, root, { recursive: true });
  return root;
}
const run = (script, root, ...args) => {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', script), '--root', root, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, all: r.stdout + r.stderr };
};
const read = (root, file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
function edit(root, file, change) {
  const doc = read(root, file);
  change(doc);
  fs.writeFileSync(path.join(root, file), JSON.stringify(doc));
}
function built() {
  const root = project();
  assert.equal(run('cash-forecast.mjs', root).code, 0);
  return root;
}

test('a project keeps its forecast in the state folder it has, whatever its name, and gets no second one', () => {
  for (const name of STATE_DIRS) {
    const root = project();
    fs.renameSync(path.join(root, STATE_DIRS.at(-1)), path.join(root, `${name}-kept`));
    fs.renameSync(path.join(root, `${name}-kept`), path.join(root, name));
    assert.equal(run('cash-forecast.mjs', root).code, 0, name);
    assert.ok(fs.existsSync(path.join(root, name, 'economics', 'cash-forecast.json')), name);
    assert.equal(run('cash-forecast-check.mjs', root).code, 0, name);
    assert.deepEqual(STATE_DIRS.filter((d) => fs.existsSync(path.join(root, d))), [name]);
  }
});

test('the forecast is computed from the bank balance, and its own check finds nothing', () => {
  const root = built();
  const f = read(root, FORECAST);
  assert.equal(f.weeks.length, 13);
  assert.equal(f.weeks[0].opening, '6187.50', 'the last entry of the last day before the start, not the first and not the later one');
  // week 1: rent 800 and hosting 19.99
  assert.deepEqual([f.weeks[0].payments, f.weeks[0].closing], ['819.99', '5367.51']);
  // January closes after rent, 4 hostings, one retainer and the salary of the 31st
  assert.equal(f.weeks[3].end, '2027-01-31');
  assert.equal(f.weeks[3].closing, '4707.54');
  const salaries = f.weeks.flatMap((w) => w.items).filter((i) => i.line === 'salary').map((i) => i.date);
  assert.deepEqual(salaries, ['2027-01-31', '2027-02-28', '2027-03-31']);
  const table = fs.readFileSync(path.join(root, '.emberdoor/economics/cash-forecast.md'), 'utf8');
  assert.match(table, /\| 1 \| 2027-01-04 \| 2027-01-10 \| 6187\.50 \| 0\.00 \| 819\.99 \| 5367\.51 \|/);
  const r = run('cash-forecast-check.mjs', root);
  assert.equal(r.code, 0, r.all);
  assert.match(r.out, /13 weeks add up/);
});

test('a backslash or a bar in a name of the plan stays inside its cell of the table', () => {
  const root = project();
  edit(root, PLAN, (d) => { d.lines[0].name = 'Rent \\| north\\'; });
  assert.equal(run('cash-forecast.mjs', root).code, 0);
  const table = fs.readFileSync(path.join(root, '.emberdoor/economics/cash-forecast.md'), 'utf8');
  const row = table.split('\n').find((l) => l.includes('north'));
  // Escaped characters taken away, the five cells of the row have six bars.
  assert.equal(row.replace(/\\./g, '').split('|').length - 1, 6, row);
  assert.match(row, /Rent \\\\\\\| north\\\\ \|/);
});

test('a forecast without its two stamps cannot be called current: 2 (review M11)', () => {
  const root = built();
  edit(root, FORECAST, (f) => { delete f.plan; delete f.bankSha256; });
  edit(root, '.emberdoor/economics/cash-plan.json', (plan) => { plan.lines[0].amount = '900.00'; });
  const r = run('cash-forecast-check.mjs', root);
  assert.equal(r.code, 2, r.all);
  assert.match(r.out, /make it again/);
});

test('AC1: week 5 opens at another balance than week 4 closed: exit 1, week 5 named', () => {
  const root = built();
  edit(root, FORECAST, (f) => { f.weeks[4].opening = '9999.00'; });
  const r = run('cash-forecast-check.mjs', root);
  assert.equal(r.code, 1);
  assert.match(r.out, /^week 5 {2}opens at 9999\.00, but week 4 closes at 4707\.54$/m);
});

test('AC2: a line with no driver: the check exits 1, and the plan is refused before anything is written', () => {
  const root = built();
  edit(root, FORECAST, (f) => { delete f.weeks[0].items[0].driver; });
  const r = run('cash-forecast-check.mjs', root);
  assert.equal(r.code, 1);
  assert.match(r.out, /week 1 {2}the line "rent" has no driver/);

  const other = project();
  edit(other, PLAN, (p) => { p.lines[1].driver = ' '; });
  const b = run('cash-forecast.mjs', other);
  assert.equal(b.code, 1);
  assert.match(b.out, /line "salary": driver is missing/);
  assert.equal(fs.existsSync(path.join(other, FORECAST)), false);
});

test('AC3: a week below zero is a signal, not a failure, and it reaches the check result', async () => {
  const root = project();
  edit(root, PLAN, (p) => { p.lines[1].amount = 4000; });
  assert.equal(run('cash-forecast.mjs', root).code, 0);
  const r = run('cash-forecast-check.mjs', root);
  assert.equal(r.code, 0, r.all);
  const weeks = [...r.out.matchAll(/^signal negative-week: week (\d+), ending \S+, closes at (-\S+)$/gm)];
  assert.ok(weeks.length > 0);
  const first = read(root, FORECAST).weeks.find((w) => w.closing.startsWith('-'));
  assert.deepEqual([Number(weeks[0][1]), weeks[0][2]], [first.week, first.closing]);
  const result = await runCheck({ plugin: 'emberdoor-economics', checkId: 'cash-forecast', target: 'scripts/cash-forecast-check.mjs', args: ['--root', root] }, { pluginDir: PLUGIN });
  assert.equal(result.status, 'pass');
  assert.match(result.evidence.find((e) => e.kind === 'stdout').excerpt, new RegExp(`signal negative-week: week ${weeks.at(-1)[1]},`));
});

test('AC4: a creditor with a priority class and no source: exit 1', () => {
  const d = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'registers', 'creditors.json'), 'utf8'));
  const row = { ...d.example[0], document: 'https://example.com/invoice', priorityClass: 'employees' };
  const r = checkRows(d, [row], { on: '2026-12-24' });
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings.map((f) => [f.rule, f.field]), [['priority-without-source', 'prioritySource']]);
  const sourced = { ...row, prioritySource: { title: 'Letter of the adviser', url: 'https://example.com/letter', checkedOn: '2026-12-20' } };
  assert.equal(checkRows(d, [sourced], { on: '2026-12-24' }).code, 0);
  assert.equal(checkRows(d, [], { on: '2026-12-24' }).code, 2, 'an empty register is not a clean one');
});

test('AC5: no bank export, no plan, no forecast or no number of weeks: exit 2, nothing written', () => {
  const gone = built();
  fs.rmSync(path.join(gone, 'bank/statement.csv'));
  assert.equal(run('cash-forecast-check.mjs', gone).code, 2);
  const root = project();
  assert.equal(run('cash-forecast-check.mjs', root).code, 2, 'no forecast yet');
  fs.rmSync(path.join(root, '.emberdoor/config.json'));
  const r = run('cash-forecast.mjs', root);
  assert.equal(r.code, 2);
  assert.match(r.all, /how many weeks ahead/);
  assert.equal(run('cash-forecast.mjs', root, '--weeks', '4').code, 0);
  fs.rmSync(path.join(root, PLAN));
  assert.equal(run('cash-forecast.mjs', root, '--weeks', '4').code, 2);
});

test('the difference from the bank: equal to the limit passes, one cent more fails, no limit is not measured', () => {
  const shifted = (limit) => {
    const root = built();
    edit(root, FORECAST, (f) => {
      const cents = (s, by) => fromMinor(toMinor(s, 2) + by, 2);
      for (const w of f.weeks) { w.opening = cents(w.opening, 100); w.closing = cents(w.closing, 100); }
    });
    edit(root, '.emberdoor/config.json', (c) => { c.finance.tolerances = limit; });
    return run('cash-forecast-check.mjs', root);
  };
  assert.equal(shifted({ bankBalance: 1 }).code, 0);
  assert.equal(shifted({ bankBalance: 0.99 }).code, 1);
  const none = shifted(undefined);
  assert.equal(none.code, 2);
  assert.match(none.out, /finance\.tolerances\.bankBalance/);
});

test('totals that do not add up, a gap between weeks and a changed input are found', () => {
  const root = built();
  edit(root, FORECAST, (f) => { f.weeks[0].payments = '800.00'; f.weeks[2].start = '2027-01-19'; });
  const r = run('cash-forecast-check.mjs', root);
  assert.equal(r.code, 1);
  assert.match(r.out, /week 1 {2}payments says 800\.00, its lines add up to 819\.99/);
  assert.match(r.out, /week 3 {2}starts on 2027-01-19, but week 2 ends on 2027-01-17/);
  const changed = built();
  edit(changed, PLAN, (p) => { p.lines.pop(); });
  assert.match(run('cash-forecast-check.mjs', changed).out, /the plan \S+ changed/);
  const bank = built();
  fs.appendFileSync(path.join(bank, 'bank/statement.csv'), '06/01/2027;Later;-1,00;5.386,50\n');
  const b = run('cash-forecast-check.mjs', bank);
  assert.equal(b.code, 1);
  assert.match(b.out, /the bank export changed/);
});

test('how far receipts may fall before cash is used up', () => {
  const root = project();
  edit(root, PLAN, (p) => {
    p.lines = [
      { id: 'in', name: 'Sale', direction: 'in', amount: 1000, first: '2027-01-04', driver: 'order 1' },
      { id: 'out', name: 'Supplier', direction: 'out', amount: 6987.5, first: '2027-01-12', driver: 'order 2' },
    ];
  });
  run('cash-forecast.mjs', root, '--weeks', '2');
  // 6187.50 + 1000 - 6987.50 = 200, one fifth of the 1000 received
  assert.match(fs.readFileSync(path.join(root, '.emberdoor/economics/cash-forecast.md'), 'utf8'), /came in 20% lower, cash would be used up in week 2/);
});

test('a plan that would lose money silently is refused', () => {
  const plan = read(FIXTURE, PLAN);
  const wrong = (change) => { const p = structuredClone(plan); change(p); return planProblems(p).join('\n'); };
  assert.equal(wrong(() => {}), '');
  assert.match(wrong((p) => { p.lines[4].first = '2026-12-20'; }), /before the forecast starts/);
  assert.match(wrong((p) => { p.lines[0].amount = -800; }), /above zero/);
  assert.match(wrong((p) => { p.lines[0].amount = 800.001; }), /at most 2 decimals/);
  assert.match(wrong((p) => { p.lines[0].evry = 'month'; }), /evry is not known/);
  assert.match(wrong((p) => { p.lines[1].id = 'rent'; }), /used twice/);
  assert.match(wrong((p) => { p.lines = []; }), /says nothing/);
  assert.match(wrong((p) => { delete p.bank.decimal; }), /bank\.decimal/);
  assert.match(planProblems(null).join(), /JSON object/);
});

test('amounts and days are read as the bank writes them, or refused', () => {
  const cases = [['1.234,56', ',', 123456], ['-1,234.56', '.', -123456], ['1 234,5 €', ',', 123450], ['€ 12', '.', 1200], ['EUR 7,00', ',', 700], ['500-', '.', -50000],
    ['1.234', '.', null], ['12,34', '.', null], ['(500,00)', ',', null], ['500 DR', '.', null], ['', '.', null]];
  for (const [text, decimal, minor] of cases) assert.equal(bankAmount(text, decimal, 2), minor, text);
  assert.equal(readDay('29/02/2027', 'DD/MM/YYYY'), null);
  assert.equal(readDay('02/01/2027', 'MM/DD/YYYY'), '2027-02-01');
  assert.equal(addMonths('2027-12-31', 2), '2028-02-29');
  assert.equal(fromMinor(toMinor('-0.05', 2), 2), '-0.05');
  assert.equal(toMinor(0.1, 2) + toMinor(0.2, 2), toMinor(0.3, 2));
});

test('which balance is the last of a day is never guessed', () => {
  const spec = { dateColumn: 'Date', balanceColumn: 'Balance', dateFormat: 'YYYY-MM-DD', decimal: '.' };
  const rows = (...days) => ['Date,Balance', ...days].join('\r\n');
  assert.equal(openingBalance(rows('2027-01-02,30', '2027-01-02,20', '2027-01-01,10'), spec, '2027-01-04', 2).minor, 3000, 'newest first');
  const one = rows('2027-01-02,30', '2027-01-02,20');
  assert.match(openingBalance(one, spec, '2027-01-04', 2).error, /bank\.order/);
  assert.equal(openingBalance(one, { ...spec, order: 'oldest-first' }, '2027-01-04', 2).minor, 2000);
  assert.match(openingBalance(rows('2027-01-04,30'), spec, '2027-01-04', 2).error, /no balance dated before/);
  assert.match(openingBalance(rows('2027-01-01,10', '2027-01-02,'), spec, '2027-01-04', 2).error, /with no balance/);
  assert.equal(openingBalance(rows('2027-01-01,', '2027-01-02,20', 'Total,'), spec, '2027-01-04', 2).minor, 2000);
  assert.match(openingBalance('a,b\n1,2', spec, '2027-01-04', 2).error, /headings/);
});

/** The export of the fixture, each line after the heading changed by `line`, the heading by `head`, with `above` before it. */
function exported(root, { line = (l) => l, head = (l) => l, above = '' }) {
  const file = path.join(root, 'bank/statement.csv');
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const at = lines.findIndex((l) => l.startsWith('Data contabile'));
  fs.writeFileSync(file, above + lines.map((l, i) => (i < at || !l ? l : i === at ? head(l) : line(l))).join('\n'));
}

test('#440: a balance in another currency is never taken for the one of the plan', () => {
  const column = (code, head = 'Divisa') => ({ head: (l) => `${l};${head}`, line: (l) => `${l};${code}` });
  const other = [{ line: (l) => l.replace(/$/, ' USD') }, { line: (l) => l.replace(/;([^;]*)$/, ';USD $1') }, { line: (l) => l.replace(/;([^;]*)$/, ';$ $1') },
    column('USD'), column('USD', 'Whatever'), column('US Dollar', 'Currency'), column('Doubloons', 'Currency'), { head: (l) => l.replace('Saldo', 'Saldo (USD)') }, { above: 'Account currency;USD\n' }, { above: 'Conto in valuta: USD\n' },
    { above: 'Saldo finale;USD 6.000,00\n' }, { above: 'Conto in dollari USD 0012\n' }, { above: 'Conto in dollari\n' }, { above: 'Saldo finale;$ 6.000,00\n' }, { above: 'Saldo finale;6.000,00USD\n' }, { above: 'Saldo;TRY 6.000,00\n' }, { above: 'Ref\nConto;USD\n' }];
  for (const [i, change] of other.entries()) {
    const root = project();
    exported(root, change);
    if (change.head && /\(USD\)/.test(change.head('Saldo'))) edit(root, PLAN, (p) => { p.bank.balanceColumn = 'Saldo (USD)'; });
    const r = run('cash-forecast.mjs', root);
    assert.equal(r.code, 2, `case ${i}: ${r.all}`);
    assert.match(r.all, /USD|TRY|\$|dollari|US Dollar|Doubloons/, `case ${i}`);
    assert.match(r.all, /EUR/);
    assert.equal(fs.existsSync(path.join(root, FORECAST)), false, `case ${i} wrote a forecast`);
  }
  const mixed = project();
  let seen = 0;
  exported(mixed, { head: (l) => `${l};Divisa`, line: (l) => `${l};${(seen += 1) === 2 ? 'USD' : 'EUR'}` });
  assert.equal(run('cash-forecast.mjs', mixed).code, 2, 'one line of many');
  const later = built();
  exported(later, column('USD'));
  // The export is not the one of the forecast, which is a finding (1 wins over 2); its currency is still said.
  const again = run('cash-forecast-check.mjs', later);
  assert.equal(again.code, 1, again.all);
  assert.match(again.all, /could not measure: the bank export speaks of "USD"/, 'the check reads the export again');
  assert.match(again.all, /the bank export changed after this forecast was made/);
  const none = built();
  edit(none, FORECAST, (d) => { delete d.currency; });
  assert.equal(run('cash-forecast-check.mjs', none).code, 2);
});

/** A small export: `more` is an extra column [heading, first cell, second cell]; `amount` and `balance` write a figure. */
function small({ amount = (x) => x, balance = (x) => x, heads = ['Importo', 'Saldo'], more = null, above = '', below = '' }) {
  const rows = [['Data', 'Descrizione', ...heads], ['01/12/2026', 'Apertura', '', balance('5.000,00')], ['15/12/2026', 'Carta USD 30', amount('-300,00'), balance('4.700,00')]];
  return `${above}${rows.map((r, i) => [...r, ...(more ? [more[i]] : [])].join(';')).join('\n')}\n${below}`;
}
const opened = (made, spec = {}) => openingBalance(small(made), { dateColumn: 'Data', balanceColumn: made.heads?.[1] ?? 'Saldo', dateFormat: 'DD/MM/YYYY', decimal: ',', ...spec }, '2027-01-04', 2, 'EUR');

test('#440: a mark of another currency, wherever it stands, is an error that names the way out', () => {
  const inColumn = [{ amount: (x) => `${x} USD` }, { amount: (x) => `$${x}` }, { amount: (x) => `${x} TRY` }, { heads: ['Importo (USD)', 'Saldo'] }, { more: ['Cur.', 'usd', 'usd'] }, { more: ['Xyz', 'usd', 'usd'] },
    { more: ['Currency', '840', '840'] }, { more: ['Divisa', 'EUR', 'USD'] }, { more: ['Currency', 'Doubloons', 'Doubloons'] }];
  const inMoney = [{ heads: ['Importo', 'Saldo (usd)'] }, { heads: ['Importo', 'Saldo in dollari'] }, { heads: ['Amount', 'Balance US Dollar'] }, { balance: (x) => `${x} USD` }];
  const outside = [{ below: 'Currency;USD\n' }, { above: 'Currency: usd\n' }, { above: 'Currency;US Dollar\n' }, { above: 'Conto USD 12345\n' }, { above: 'Conto in franchi\n' }];
  for (const [list, way] of [[inColumn, /bank\.ignoreColumns/], [inMoney, /Use the export of an account in EUR/], [outside, /bank\.ignoreOutsideTable/]]) {
    for (const [i, made] of list.entries()) assert.match(opened(made).error ?? 'no error', way, `${way} ${i}`);
  }
});

test('#440: the settings make an honest export readable, and say no more than they are told', () => {
  const card = { more: ['Divisa originale', 'EUR', 'USD'] };
  assert.equal(opened(card, { ignoreColumns: ['Divisa originale'] }).minor, 470_000);
  assert.match(opened(card, { ignoreColumns: ['Divisa originale'] }).notes.join('\n'), /names no currency.*\nleft out of the bank export.*"USD" in the column "Divisa originale"/);
  assert.equal(opened({ more: ['Causale', 'CUP', 'TOP'] }, { ignoreColumns: ['Causale'] }).minor, 470_000);
  assert.equal(opened({ above: 'Controvalore USD 6.000\n' }, { ignoreOutsideTable: true }).minor, 470_000);
  const named = opened({ ...card, more: ['Div', 'EUR', 'EUR'], above: 'Controvalore USD 6.000\n', amount: (x) => `${x} USD` }, { currencyColumn: 'Div' });
  assert.equal(named.minor, 470_000);
  assert.match(named.notes.join('\n'), /^left out of the bank export, as the settings in bank say: "USD" in the column "Importo", "USD" in row 1, outside the table\. Check/);
  assert.match(opened(card, { currencyColumn: 'Divisa originale' }).error, /"USD"/);
  assert.match(opened({ more: ['Div', 'EUR', ''] }, { currencyColumn: 'Div' }).error, /has no currency/);
  assert.match(opened({ balance: (x) => `${x} USD`, more: ['Div', 'EUR', 'EUR'] }, { currencyColumn: 'Div' }).error, /"USD" in the column "Saldo"/, 'the money itself is always read');
  assert.match(opened({}, { ignoreColumns: ['Nope'] }).error, /no column "Nope"/);
  assert.match(opened({}, { ignoreColumns: ['Saldo'] }).error, /cannot name/);
  const settled = { ...JSON.parse(fs.readFileSync(path.join(FIXTURE, PLAN), 'utf8')) };
  for (const [key, value] of [['currency', 'euro'], ['ignoreColumns', 'Importo'], ['ignoreOutsideTable', 'yes'], ['currencyColumn', '']]) assert.match(planProblems({ ...settled, bank: { ...settled.bank, [key]: value } }).join(), new RegExp(`bank\\.${key}`));
  assert.deepEqual(opened({}, { currency: 'EUR' }).notes, []);
  assert.match(opened({}, { currency: 'USD' }).error, /the statement is in USD \(bank\.currency\) and the plan is in EUR/);
});

test('#440: the declared currency named about something else is no proof, and the run says so', () => {
  const beside = [{ above: 'Controvalore EUR\n' }, { above: 'Spese del conto: 2,00 EUR\n' }, { more: ['Costi', '2,00 EUR', '1,00 EUR'] }, { more: ['Xyz', 'EUR', 'EUR'] }, { more: ['Importo in valuta', '2,00 EUR', ''] }, { heads: ['Importo (EUR)', 'Saldo'] }];
  for (const made of beside) assert.match(opened(made).notes.join(), /names EUR only in .*which may be about something else: its amounts are taken to be in EUR/, JSON.stringify(made));
  const proof = [{ heads: ['Importo', 'Saldo EUR'] }, { balance: (x) => `${x} EUR` }, { balance: (x) => `\u20ac ${x}` }, { more: ['Divisa', 'EUR', 'EUR'] }, { more: ['Currency', '978', '978'] }];
  for (const made of proof) assert.deepEqual(opened(made).notes, [], JSON.stringify(made));
  assert.deepEqual(opened({ more: ['Div', 'EUR', 'EUR'] }, { currencyColumn: 'Div' }).notes, []);
});

test('#440: another currency that a setting leaves out is named at every run, also when the currency is declared', () => {
  const above = 'Conto USD 0012\n';
  const cases = [[{ above }, { ignoreOutsideTable: true, currency: 'EUR' }, 'in row 1, outside the table'], [{ above, heads: ['Importo', 'Saldo EUR'] }, { ignoreOutsideTable: true }, 'in row 1, outside the table'],
    [{ more: ['Divisa', 'USD', 'USD'] }, { ignoreColumns: ['Divisa'], currency: 'EUR' }, 'in the column "Divisa"'], [{ above, more: ['Div', 'EUR', 'EUR'] }, { currencyColumn: 'Div' }, 'in row 1, outside the table']];
  for (const [made, spec, place] of cases) assert.deepEqual(opened(made, spec).notes, [`left out of the bank export, as the settings in bank say: "USD" ${place}. Check that it is not the currency of the account`]);
  assert.deepEqual(opened({ above: 'Periodo 2026\n' }, { ignoreOutsideTable: true, currency: 'EUR' }).notes, []);
  const root = project();
  exported(root, { above });
  edit(root, PLAN, (p) => { p.bank = { ...p.bank, ignoreOutsideTable: true, currency: 'EUR' }; });
  assert.match(run('cash-forecast.mjs', root).out, /note: left out of the bank export.*"USD" in row 1/);
  assert.match(run('cash-forecast-check.mjs', root).out, /note: left out of the bank export/);
  assert.match(JSON.parse(run('cash-forecast-check.mjs', root, '--json').out).notes.join(), /"USD" in row 1/);
});

test('#440: honest exports keep their figure', () => {
  for (const made of [{}, { more: ['Divisa', 'EUR', 'eur'] }, { more: ['Currency', '978', '978'] }, { more: ['Valuta', '31/12/2026', '31/12/2026'] }, { more: ['Importo in valuta', '', '300,00'] }, { more: ['Tipo', 'POS', 'ATM'] },
    { heads: ['Importo', 'Saldo EUR'] }, { above: 'Conto in euro\nIBAN;IT60 X054 2811 1010 0000 0123 456\nBOB SMITH;CONTO TOP\ndal 01/12 all 31/12\n' }]) assert.equal(opened(made).minor, 470_000, JSON.stringify(made));
});

test('#440: every run says when the export does not name its currency', () => {
  const root = project();
  const made = run('cash-forecast.mjs', root);
  const NOTE = /note: the bank export names no currency: its amounts are taken to be in EUR, the currency you declared/;
  assert.equal(made.code, 0, made.all);
  assert.match(made.out, NOTE);
  assert.match(fs.readFileSync(path.join(root, FORECAST.replace(/json$/, 'md')), 'utf8'), /names no currency/, 'also in the table a person reads');
  const checked = run('cash-forecast-check.mjs', root);
  assert.equal(checked.code, 0, checked.all);
  assert.match(checked.out, NOTE);
  assert.match(JSON.parse(run('cash-forecast-check.mjs', root, '--json').out).notes.join(), NOTE);
  for (const currency of ['USD', 'CAD']) { // one file, two plans: each run says that nobody checked which dollar it is
    const dollars = project();
    edit(dollars, PLAN, (p) => { p.currency = currency; });
    exported(dollars, { line: (l) => l.replace(/;([^;]*)$/, ';$ $1') });
    assert.match(run('cash-forecast.mjs', dollars).out, /writes only "\$", which several currencies use/, currency);
    assert.match(JSON.parse(run('cash-forecast-check.mjs', dollars, '--json').out).notes.join(), /writes only "\$"/, currency);
  }
  for (const says of [{ line: (l) => l.replace(/$/, ' EUR') }, { line: (l) => l.replace(/$/, ' \u20ac') }, { head: (l) => `${l};Divisa`, line: (l) => `${l};EUR` }]) {
    const named = project();
    exported(named, says);
    assert.doesNotMatch(run('cash-forecast.mjs', named).out, /taken to be in/);
  }
});

test('#440: the currency of the plan, written in any of these ways, is read as before', () => {
  const same = [{ line: (l) => l.replace(/$/, ' EUR') }, { line: (l) => l.replace(/$/, ' \u20ac') }, { head: (l) => `${l};Divisa`, line: (l) => `${l};EUR` }, { head: (l) => `${l};Currency`, line: (l) => `${l};Euro` },
    { head: (l) => `${l};Valuta`, line: (l) => `${l};31/12/2026` }, { head: (l) => `${l};Type`, line: (l) => `${l};POS` }, { above: 'Account currency;EUR\n' }, { above: 'Data valuta;31/12/2026\n' },
    { above: 'Saldo finale;EUR 6.187,50\n' }, { above: 'Saldo finale;\u20ac 6.187,50\n' }, { above: 'CONTO TOP;BOB SMITH\n' }, { above: 'IBAN;IT60 X054 2811 1010 0000 0123 456\nBIC;BCITITMM\nVIA ROMA 12 SRL TEL 02 123\n' }];
  for (const [i, change] of same.entries()) {
    const root = project();
    exported(root, change);
    const r = run('cash-forecast.mjs', root);
    assert.equal(r.code, 0, `case ${i}: ${r.all}`);
    assert.match(r.out, /opening 6187\.50 EUR/);
  }
  const canada = project();
  edit(canada, PLAN, (p) => { p.currency = 'CAD'; });
  exported(canada, { line: (l) => l.replace(/;([^;]*)$/, ';$ $1') });
  assert.equal(run('cash-forecast.mjs', canada).code, 0, 'a dollar sign is how a bank in Canada writes its own');
});
