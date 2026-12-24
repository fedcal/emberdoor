/** Every script answers in a time that grows with its input, or says that the input is too large (exit 2). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { parseAmount } from '../lib/amount.mjs';
import { PLUGIN, inOwnProcess, month } from './helpers.mjs';

const lib = (name) => JSON.stringify(pathToFileURL(path.join(PLUGIN, 'lib', name)).href);
const EUR = '{ currency: "EUR", decimals: 2 }';

/** The code prints one line when it is done; a loop whose time grows with the square is stopped first. */
function assertEnds(code, expected) {
  const r = inOwnProcess(code);
  assert.equal(r.signal, null, 'it was still running when it was stopped');
  assert.equal(r.stderr, '');
  assert.match(r.stdout, expected);
}

test('a row cannot choose how much work its amounts are', () => {
  for (const decimals of [300_000_000, 1e9, 4, 1, -1, 0.5, '2', undefined, null]) assert.equal(parseAmount('1', decimals), null, String(decimals));
  for (const decimals of [300_000_000, 1_000_000_000]) {
    const m = month();
    m.put('invoice-intents', m.rows('invoice-intents').map((r) => ({ ...r, decimals })));
    const r = m.run('check-invoice-intents.mjs');
    assert.equal(r.exit, 1);
    assert.ok(r.rules.includes('unreadable-amount'));
    assert.match(r.report.notes.join(), /0 rows added up/);
  }
});

test('one entry with very many lines, and very many seals', () => {
  assertEnds(`import { entriesOf } from ${lib('journal.mjs')};
    const rows = Array.from({ length: 400_000 }, (_, i) => ({ entry: '9', date: '2026-01-20', account: '1', [i % 2 ? 'debit' : 'credit']: '1.00', description: 'x' }));
    console.log(entriesOf(rows, ${EUR}).entries.get('9').lines.length);`, /^400000$/m);
  assertEnds(`import { chain } from ${lib('sealing.mjs')};
    console.log(chain([], Array.from({ length: 200_000 }, (_, i) => ['entry', String(i), i]), 'Ada Example').length);`, /^200000$/m);
});

test('very many entries against very many closed periods, overlapping or not', () => {
  const day = 'const day = (n) => new Date(Date.UTC(2000, 0, 1) + n * 864e5).toISOString().slice(0, 10);';
  for (const [last, expected] of [['day(i)', /^0 0$/m], ['day(29_999)', /^29999 0$/m]]) {
    assertEnds(`import { journalFindings } from ${lib('journal.mjs')};
      ${day}
      const N = 30_000;
      const periods = Array.from({ length: N }, (_, i) => ({ id: 'p' + i, first: day(i), last: ${last} }));
      const journal = Array.from({ length: 2 * N }, (_, i) => ({ entry: 'e' + (i >> 1), date: day(i >> 1), account: '1', [i % 2 ? 'debit' : 'credit']: '1.00', description: 'x' }));
      const seals = [...Array.from({ length: N }, (_, i) => ({ id: 'e' + i, covers: 'entry', of: 'e' + i })), ...periods.map((p) => ({ id: p.id, covers: 'period', of: p.id }))];
      const r = journalFindings({ rows: { 'accounting-periods': periods, journal, 'journal-seals': seals }, money: ${EUR} });
      const count = (rule) => r.findings.filter((f) => f.rule === rule).length;
      console.log(count('periods-overlap'), count('inside-a-closed-period'));`, expected);
  }
});

test('an entry is found in whichever closed period holds it, also when periods overlap', () => {
  assertEnds(`import { firstRangeOf } from ${lib('journal.mjs')};
    const ranges = [{ first: '2026-02-01', last: '2026-02-10' }, { first: '2026-01-05', last: '2026-02-20' }, { first: '2026-03-02', last: '2026-03-01' }];
    const days = ['2026-01-04', '2026-01-05', '2026-02-01', '2026-02-10', '2026-02-11', '2026-02-20', '2026-02-21', '2026-03-01', '2026-02-01'];
    const at = firstRangeOf(days, ranges);
    console.log(days.map((d) => ranges.indexOf(at.get(d))).join(' '));`, /^-1 1 0 0 1 1 -1 -1 0$/m);
});

const over = (m, name, script = 'check-journal.mjs') => {
  const r = m.run(script);
  assert.equal(r.exit, 2, r.said.slice(0, 400));
  assert.ok(r.report.unmeasured.some((u) => u.includes(name) && /limit/.test(u)), r.said.slice(0, 400));
  assert.deepEqual(r.rules, [], 'nothing of it was judged');
};

test('past a limit the answer is 2: the file, a line, a cell, the columns', () => {
  const at = (m, name) => path.join(m.root, '.emberdoor', 'registers', name);
  const size = month();
  fs.truncateSync(at(size, 'journal.csv'), 17 * 1024 * 1024);
  over(size, 'journal.csv');
  const line = month();
  line.edit('journal.csv', 'Stickers', 'S'.repeat(30_000));
  over(line, 'journal.csv');
  const plain = month();
  plain.edit('journal.csv', 'Stickers', 'S'.repeat(10_001));
  over(plain, 'journal.csv');
  const cell = month(); // each line is short, the cell is not
  cell.edit('journal.csv', 'Stickers', `"${'Stickers\n'.repeat(3_000)}"`);
  over(cell, 'journal.csv');
  const quotes = month();
  quotes.edit('journal.csv', 'Stickers', `"${'""\n'.repeat(8_000)}"`);
  over(quotes, 'journal.csv');
  const columns = month();
  columns.edit('journal.csv', 'corrects', `corrects,${Array.from({ length: 300 }, (_, i) => `document.p${i}`).join()}`);
  over(columns, 'journal.csv');
  const json = month();
  json.put('invoice-intents', json.rows('invoice-intents').map((r) => ({ ...r, description: `\\"${'x'.repeat(30_000)}` })));
  over(json, 'invoice-intents.json', 'check-invoice-intents.mjs');
});

test('a JSON register on one line is not a line that is too long', () => {
  const m = month();
  m.put('invoice-intents', Array.from({ length: 500 }, (_, i) => ({ ...m.rows('invoice-intents')[0], id: `i${i}`, number: `n${i}` })));
  assert.equal(m.run('check-invoice-intents.mjs').exit, 0);
});
