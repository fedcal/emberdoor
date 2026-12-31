/** Every script answers in a time that grows with its input, or says that the input is too large (exit 2). */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { parseAmount } from '../lib/amount.mjs';
import { csvShape } from '../lib/bounds.mjs';
import { kernelRoot } from '../lib/kernel.mjs';
import { PLUGIN, inOwnProcess, month } from './helpers.mjs';

const { parseCsv } = await import(pathToFileURL(path.join(kernelRoot(), 'lib', 'parse', 'csv.mjs')));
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

const at = (m, name) => path.join(m.root, '.emberdoor', 'registers', name);
const names = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const table = (header, cells, rows, mark = ',') => `${[header.join(mark), ...Array.from({ length: rows }, () => cells.join(mark))].join('\n')}\n`;

test('no spelling of the header or of a row hides its columns, and each answer comes in time', () => {
  // A break in quotes every 400 names, so that no line of the file is long.
  const many = names(4_000, (i) => (i % 400 === 0 ? `"document.p\n${i}"` : `document.p${i}`));
  const row = ['x', ...names(4_000, () => 'y')];
  const shapes = {
    'a line break in quotes': table(['"no\nte"', ...many], row, 280),
    'a carriage return in quotes': table(['"no\rte"', ...many], row, 280),
    'a break and doubled quotes': table(['"n""o\r\nte"', ...many], row, 280),
    'a break in a later column': table(['id', '"no\nte"', ...many], ['a', ...row], 280),
    'every name in quotes, each with a break': table(['id', ...names(4_000, (i) => `"document.p${i}\n"`)], row, 280),
    'a mark at the start': `\uFEFF${table(['"no\nte"', ...many], row, 280)}`,
    'two marks at the start': `\uFEFF\uFEFF${table(['"no\nte"', ...many], row, 280)}`,
    'semicolons': table(['"no\nte"', ...many], row, 280, ';'),
    'semicolons, with a comma in the first line': table(['"n,o\nte"', ...many], row, 280, ';'),
    'a blank line first': `\n${table(many, row.slice(1), 280)}`,
    'a long row under a short header': `id,entry\na,${names(4_000, () => 'y').join()}\n`,
    'many parts of one field, few columns': table(['id', ...names(90, (i) => `document.p${i}`)], ['x', ...names(90, () => 'y')], 80_000),
    'very many cells': table(names(90, (i) => `c${i}`), names(90, () => ''), 80_000),
    'very many empty lines': `id,entry\n${'\n'.repeat(8_000_000)}`,
  };
  for (const [label, text] of Object.entries(shapes)) {
    const m = month();
    fs.writeFileSync(at(m, 'journal.csv'), text);
    const r = m.run('check-journal.mjs'); // it throws when the script had to be stopped
    assert.equal(r.exit, 2, label);
    assert.ok(r.report.unmeasured.some((u) => /journal\.csv/.test(u) && /limit/.test(u)), `${label}: ${r.said.slice(0, 300)}`);
    assert.deepEqual(r.rules, [], label);
  }
});

test('a JSON register has the same limits: fields of a row, rows, depth', () => {
  const row = (extra) => `{"register":"invoice-intents","rows":[${extra}]}`;
  for (const [label, text] of Object.entries({
    'fields of one row': row(`{${names(200_000, (i) => `"f${i}":1`).join()}}`),
    'parts of one field': row(`{"id":"a","basis":{${names(200_000, (i) => `"f${i}":1`).join()}}}`),
    'rows with nothing in them': row(names(300_000, () => '{}').join()),
    depth: row(`{"id":${'['.repeat(100_000)}${']'.repeat(100_000)}}`),
  })) {
    const m = month();
    fs.writeFileSync(at(m, 'invoice-intents.json'), text);
    over(m, 'invoice-intents.json', 'check-invoice-intents.mjs');
    assert.ok(label);
  }
});

test('the largest table inside the limits is judged in time', () => {
  const m = month();
  const parts = names(10, (i) => `document.p${i}`);
  fs.writeFileSync(at(m, 'journal.csv'), table(['id', ...names(78, (i) => `c${i}`), ...parts], names(89, () => 'y'), 20_000));
  const r = m.run('check-journal.mjs');
  assert.equal(r.exit, 1);
  assert.match(r.report.findings.at(-1).message, /^\d+ more findings are not listed$/);
  assert.ok(r.rules.length < 3_000);
});

test('the columns and cells that are counted are the ones the reader of the kernel finds', () => {
  const alphabet = ['"', '""', ',', ';', '\n', '\r', '\r\n', 'a', '.', ' ', '\uFEFF'];
  let seed = 7;
  const next = (n) => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return Math.floor(seed / 65_536) % n; };
  let compared = 0;
  for (let i = 0; i < 30_000; i += 1) {
    const text = Array.from({ length: 1 + next(14) }, () => alphabet[next(alphabet.length)]).join('');
    for (const delimiter of [',', ';']) {
      const read = parseCsv(text, { delimiter });
      if (!read.ok) continue; // the kernel refuses it, so no work follows
      compared += 1;
      const shape = csvShape(text.replace(/^\uFEFF/, ''), delimiter);
      assert.equal(shape.rows, read.value.length, JSON.stringify(text));
      assert.equal(shape.columns, Math.max(0, ...read.value.map((r) => r.length)), JSON.stringify(text));
      assert.equal(shape.cell, Math.max(0, ...read.value.flat().map((c) => c.length)), JSON.stringify(text));
    }
  }
  assert.ok(compared > 5_000, `${compared} texts were compared`);
});
