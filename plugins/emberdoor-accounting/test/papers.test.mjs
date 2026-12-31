/** REQ-CONS-FIN-018 and -019: an account against its bank, the close file, and what is drawn from it (ROADMAP M122). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { matchLines, readLines } from '../lib/bank-lines.mjs';
import { PLUGIN, month, sealedMonth } from './helpers.mjs';

const core = (m, script, ...args) => {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, '..', 'emberdoor-core', 'scripts', script), ...args], { cwd: m.root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: m.root } });
  return { exit: r.status, out: r.stdout + r.stderr };
};
const read = (m, rel) => fs.readFileSync(path.join(m.root, rel), 'utf8');
const paperIn = (r) => { const line = r.report.notes.find((n) => n.startsWith('workpaper: ')); assert.ok(line, r.said); return line.slice('workpaper: '.length); };
const kept = (m) => { try { return fs.readdirSync(path.join(m.root, '.emberdoor', 'workpapers')); } catch { return []; } };
const match = (m, ...args) => m.run('match-statement.mjs', '2026-01', '--account', '1000', '--file', 'bank/january.csv', ...args);
const configured = (m, change) => { const file = path.join(m.root, '.emberdoor', 'config.json'); const cfg = JSON.parse(fs.readFileSync(file, 'utf8')); Object.assign(cfg.accounting.statements['1000'], change); fs.writeFileSync(file, JSON.stringify(cfg)); };

test('018.2: 40 bank lines, 38 with an entry: the workpaper lists exactly the 2 that are left', () => {
  const m = month('month-end');
  const r = match(m, '--workpaper', '--by', 'close-controller');
  assert.equal(r.exit, 0, r.said);
  assert.match(r.report.notes[0], /40 lines on the statement, 38 in the journal, 38 found each other/);
  const paper = paperIn(r);
  assert.equal(core(m, 'workpaper-verify.mjs', paper).exit, 0);
  const body = read(m, JSON.parse(read(m, paper)).body);
  assert.match(body, /On the statement, not in the journal: 2\n/);
  assert.match(body, /In the journal, not on the statement: 0\n/);
  assert.deepEqual(body.split('\n').filter((l) => /^\| \d+ \|/.test(l)).map((l) => l.split(' | ')[3]), ['Account fee', 'Unknown sender']);
  assert.equal(JSON.parse(read(m, paper)).computed[0].figure, '-35.71');
});

test('an entry the bank does not show yet is listed on its side', () => {
  const m = month('month-end');
  fs.writeFileSync(path.join(m.root, 'bank/january.csv'), read(m, 'bank/january.csv').replace(/^.*;Payment 5\n/m, ''));
  const r = match(m);
  assert.equal(r.exit, 0, r.said);
  assert.equal(r.report.notes.filter((n) => n.startsWith('not on the statement: entry 6')).length, 1, r.said);
  assert.deepEqual(kept(m), [], 'without --workpaper nothing is written');
});

test('two payments that could be either are listed, never chosen; as many on one day go together', () => {
  const line = (date, units, more) => ({ date, units, ...more });
  const [o1, o2] = [line('2026-01-10', -500n, { line: 1 }), line('2026-01-12', -500n, { line: 2 })];
  const i1 = line('2026-01-11', -500n, { entry: '7' });
  const either = matchLines([o1, o2], [i1], 3);
  assert.equal(either.pairs.length, 0);
  assert.deepEqual([either.outside.length, either.inside[0].could.length], [2, 2]);
  const twins = matchLines([o1, { ...o1, line: 3 }], [{ ...i1, date: o1.date }, { ...i1, date: o1.date, entry: '8' }], 0);
  assert.equal(twins.pairs.length, 2);
  assert.equal(matchLines([o1], [i1], 0).pairs.length, 0, 'a day apart, and no day was allowed');
  assert.equal(matchLines([o1], [{ ...i1, units: 500n }], 3).pairs.length, 0, 'money in is not money out');
});

test('2: nobody said how the bank writes, a day or an amount that can be read two ways, another month, no such file', () => {
  const none = month('month-end');
  none.config({ accounting: { currency: 'EUR', decimals: 2 } });
  assert.equal(match(none).exit, 2);
  assert.match(match(none).said, /how does this statement write its lines/);
  for (const change of [{ decimal: '.' }, { dateFormat: 'YYYY-MM-DD' }, { dateColumn: 'Datum' }, { matchDays: undefined }, { colour: 'red' }]) {
    const m = month('month-end');
    configured(m, change);
    assert.equal(match(m).exit, 2, JSON.stringify(change));
  }
  const m = month('month-end');
  assert.equal(m.run('match-statement.mjs', '2026-01', '--account', '1000', '--file', 'bank/none.csv').exit, 2);
  assert.equal(m.run('match-statement.mjs', '2026-01', '--account', '9999', '--file', 'bank/january.csv').exit, 2);
  fs.writeFileSync(path.join(m.root, 'bank/january.csv'), read(m, 'bank/january.csv').replaceAll('/01/2026', '/02/2026').replaceAll(/^(29|30|31)\/02/gm, '28/02'));
  assert.equal(match(m).exit, 2, 'no line of January');
});

test('two columns for money in and out, an American day, and a thousands sign', () => {
  const spec = { dateColumn: 'Date', inColumn: 'Credit', outColumn: 'Debit', dateFormat: 'MM/DD/YYYY', decimal: '.', currency: 'USD', matchDays: 0 };
  const { lines } = readLines('Date,Debit,Credit\n01/31/2026,"1,250.00",\n01/30/2026,,$12.5\n01/29/2026,-3.00,\n', spec, 2);
  assert.deepEqual(lines.map((l) => [l.date, l.units]), [['2026-01-31', -125000n], ['2026-01-30', 1250n], ['2026-01-29', -300n]]);
  assert.match(readLines('Date,Debit,Credit\n01/31/2026,(5.00),\n', spec, 2).error, /row 2/, 'brackets could mean minus');
});

test('a statement in another currency than the books is never paired with them, nor called by their currency', () => {
  const lines = (change, head = (l) => l) => (text) => text.split('\n').map((l) => (l.startsWith('Data;') ? head(l) : /^\d\d\//.test(l) ? change(l) : l)).join('\n');
  const cases = [lines((l) => l.replace(/,(\d\d);/, ',$1 USD;')), lines((l) => l.replace(/;(-?\d)/, ';$$ $1')), lines((l) => `${l};USD`, (l) => `${l};Divisa`), (text) => `Saldo finale;USD 6.000,00\n${text}`, (text) => `Conto in dollari USD 0012\n${text}`];
  for (const [i, change] of cases.entries()) {
    const m = month('month-end');
    const before = read(m, 'bank/january.csv');
    assert.notEqual(change(before), before);
    fs.writeFileSync(path.join(m.root, 'bank/january.csv'), change(before));
    const r = match(m, '--workpaper');
    assert.equal(r.exit, 2, `case ${i}: ${r.said}`);
    assert.match(r.said, /speaks of \\?"(?:USD|\$)\\?" in [^,]+(?:, outside the table)?, and the account is said to be in EUR/);
    configured(m, { currency: 'USD' });
    const said = match(m, '--workpaper');
    assert.equal(said.exit, 2, 'an account in dollars, books in euro');
    assert.match(said.said, /nothing was converted/);
    configured(m, { currency: undefined });
    assert.match(match(m).said, /in which currency is this account/);
    assert.deepEqual(kept(m), []);
  }
});

const text = (m) => read(m, 'bank/january.csv');
test('every run says when the export does not name its currency, and so does its paper', () => {
  const NOTE = /the bank export names no currency: its amounts are taken to be in EUR, the currency you declared/;
  const m = month('month-end');
  const r = match(m, '--workpaper');
  assert.equal(r.exit, 0, r.said);
  assert.match(r.said, NOTE);
  assert.match(read(m, paperIn(r)), NOTE);
  const beside = month('month-end');
  fs.writeFileSync(path.join(beside.root, 'bank/january.csv'), `Controvalore EUR\n${text(beside)}`);
  assert.match(match(beside).said, /names EUR only in row 1, outside the table, which may be about something else/);
  const named = month('month-end');
  fs.writeFileSync(path.join(named.root, 'bank/january.csv'), text(named).split('\n').map((l) => (l.startsWith('Data;') ? `${l};Divisa` : /^\d\d\//.test(l) ? `${l};EUR` : l)).join('\n'));
  assert.doesNotMatch(match(named).said, /taken to be in|left out of the bank export/);
  const hidden = month('month-end');
  fs.writeFileSync(path.join(hidden.root, 'bank/january.csv'), `Conto USD 0012\n${text(named)}`);
  configured(hidden, { ignoreOutsideTable: true });
  const r2 = match(hidden, '--workpaper');
  assert.equal(r2.exit, 0, r2.said);
  assert.match(r2.said, /left out of the bank export/);
  assert.match(read(hidden, paperIn(r2)), /left out of the bank export.*USD.*row 1/);
});

test('the original currency of card payments stops the pairing until the column is left out, and the message says how', () => {
  const m = month('month-end');
  const text = read(m, 'bank/january.csv');
  let seen = 0;
  fs.writeFileSync(path.join(m.root, 'bank/january.csv'), text.split('\n').map((l) => (l.startsWith('Data;') ? `${l};Divisa originale` : /^\d\d\//.test(l) ? `${l};${(seen += 1) % 2 ? 'EUR' : 'USD'}` : l)).join('\n'));
  const r = match(m);
  assert.equal(r.exit, 2, r.said);
  assert.match(r.said, /add it to accounting\.statements\.1000\.ignoreColumns/);
  configured(m, { ignoreColumns: ['Divisa originale'] });
  const again = match(m);
  assert.equal(again.exit, 0, again.said);
  assert.match(again.said, /38 found each other/);
  assert.match(again.said, /left out of the bank export, as the settings in accounting\.statements\.1000 say: .{0,3}USD.{0,3} in the column/, 'and it is said each time');
  configured(m, { ignoreColumns: 'Divisa originale' });
  assert.match(match(m).said, /ignoreColumns must be a list of headings/);
});

test('the reader of currencies is one file, copied from emberdoor-economics', () => {
  const at = (plugin) => fs.readFileSync(new URL(`../../${plugin}/lib/currency-marks.mjs`, import.meta.url), 'utf8');
  assert.equal(at('emberdoor-accounting'), at('emberdoor-economics'));
});

const close = (m, ...args) => m.run('check-close.mjs', '2026-01', ...args);

test('018.3: a trial balance that does not tie stops the close with 1, and no close file is written', () => {
  const m = sealedMonth();
  m.edit('trial-balance.csv', '4879.50', '4879.51');
  const r = close(m, '--workpaper');
  assert.equal(r.exit, 1);
  assert.match(r.said, /No workpaper was written/);
  assert.deepEqual(kept(m), []);
});

const LINES = [
  ['cash', 'balance-sheet', 'Cash at bank', ['1000'], 'debit', '4879.50'], ['customers', 'balance-sheet', 'Customers', ['1100'], 'debit', '0.30'], ['capital', 'balance-sheet', 'Capital', ['3000'], 'credit', '5000.00'],
  ['sales', 'profit-and-loss', 'Sales', ['4000'], 'credit', '0.30'], ['rent', 'profit-and-loss', 'Rent', ['5000'], 'debit', '120.50'],
].map(([id, statement, line, accounts, side, amount]) => ({ id, period: '2026-01', statement, line, accounts, side, amount }));
function drafted() {
  const m = sealedMonth();
  m.config({ accounting: { currency: 'EUR', decimals: 2, tolerances: { reconciliation: '0', statements: '0' } } });
  m.put('statement-lines', LINES);
  return m;
}
const draft = (m, ...args) => m.run('statements-tie-check.mjs', '2026-01', ...args);

test('018.4: with no close file the first check of the draft answers 2, and the draft is not kept', () => {
  const m = drafted();
  const first = m.run('close-file-check.mjs', '2026-01');
  assert.equal(first.exit, 2);
  assert.match(first.said, /no close file for 2026-01/);
  assert.equal(draft(m).exit, 0, 'the sums alone can still be compared');
  assert.equal(draft(m, '--workpaper').exit, 2);
  assert.deepEqual(kept(m), []);
});

test('the close file and the draft say what they are, and carry the notice of the act', () => {
  const m = drafted();
  const closed = close(m, '--workpaper');
  assert.equal(closed.exit, 0, closed.said);
  assert.equal(m.run('close-file-check.mjs', '2026-01').exit, 0);
  const r = draft(m, '--workpaper', '--by', 'statements-preparer');
  assert.equal(r.exit, 0, r.said);
  for (const paper of [paperIn(closed), paperIn(r)]) {
    assert.equal(core(m, 'workpaper-verify.mjs', paper).exit, 0);
    assert.equal(core(m, 'claims-lint.mjs', paper).exit, 0);
    const doc = JSON.parse(read(m, paper));
    assert.deepEqual([doc.reservedAct, doc.professionalReview.required, doc.professionalReview.reviewer], ['review-or-compilation-report', true, null]);
    assert.match(read(m, doc.body), /This is not a review or a compilation report/);
  }
  assert.equal(JSON.parse(read(m, paperIn(r))).inputs[0].path, paperIn(closed), 'the draft rests on the close file');
});

test('019.2: a trial balance changed after the close makes the close file and everything drawn from it old', () => {
  const m = drafted();
  const papers = [paperIn(close(m, '--workpaper')), paperIn(draft(m, '--workpaper'))];
  m.edit('trial-balance.csv', 'jan-1100,2026-01,1100,0.30,', 'jan-1100,2026-01,1100,0.30, ');
  assert.equal(m.run('close-file-check.mjs', '2026-01').exit, 1);
  const r = core(m, 'workpaper-verify.mjs', ...papers);
  assert.equal(r.exit, 1);
  for (const paper of papers) assert.match(r.out, new RegExp(`${paper.replaceAll('.', '\\.')}: \\S*trial-balance\\.csv changed after`));
  assert.equal(draft(m, '--workpaper').exit, 1, 'no new draft from an old close');
  const again = paperIn(close(m, '--workpaper'));
  assert.match(again, /close-2026-01-2\.json$/, 'the first close file stays as it was');
  assert.equal(m.run('close-file-check.mjs', '2026-01').exit, 0, 'the newest counts');
});
