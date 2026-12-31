/** ROADMAP M132: each pack's register is checked on files as people keep them. */
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';

import { containerProblem, gtinProblem, ssccProblem } from '../lib/codes.mjs';
import { parseAmount, parseDay, readTable } from '../lib/table-file.mjs';
import { cleanUp, project, run } from './helpers.mjs';

after(cleanUp);
const check = async (pack, record, name, text) => run(project([], { [name]: text }, { repo: false }), ['check', pack, record, name]);

describe('reading', () => {
  test('separators, quotes, line ends inside a cell, a byte-order mark and accents', () => {
    const t = readTable('\uFEFFNome;Quantità\r\n"Rossi; ""A""\nsecondo rigo";2\r\nBlu;3', 'a.csv');
    assert.deepEqual(t.headings, ['nome', 'quantita']);
    assert.deepEqual(t.rows.map((r) => [r.line, r.cells.nome]), [[2, 'Rossi; "A"\nsecondo rigo'], [4, 'Blu']]);
    assert.match(readTable('a,b\n"x,1', 'a.csv').problems[0], /never closed/);
    assert.match(readTable('', 'a.csv').problems[0], /empty/);
    assert.match(readTable('a,a\n1,2', 'a.csv').problems[0], /two columns/);
    assert.equal(readTable('{"items":[{"a":1}]}', 'a.json').rows.length, 1);
  });
  test('days and amounts, Italian and English', () => {
    assert.deepEqual(parseDay('31/12/2026'), { day: '2026-12-31', assumed: false });
    assert.deepEqual(parseDay('03/04/2026'), { day: '2026-04-03', assumed: true });
    assert.equal(parseDay('12/31/2026').day, '2026-12-31');
    assert.equal(parseDay('5 gennaio 2026').day, '2026-01-05');
    for (const bad of ['31/02/2026', 'soon', '2026-13-01']) assert.ok(!parseDay(bad)?.day, bad);
    for (const [text, value, currency] of [['12.000 €', 12000, 'EUR'], ['1.250,50', 1250.5, null], ['1,250.50 USD', 1250.5, 'USD'], ['12,5', 12.5, null], ['0.125', 0.125, null], ['€ 1\u00a0000', 1000, 'EUR']]) assert.deepEqual(parseAmount(text), { value, currency }, text);
    assert.equal(parseAmount('free'), null);
  });
  test('check digits, on public examples', () => {
    for (const ok of ['4006381333931', '96385074', '036000291452']) assert.equal(gtinProblem(ok), null, ok);
    assert.match(gtinProblem('4006381333932'), /should be 1/);
    assert.match(gtinProblem('36000291452'), /dropped a zero/);
    assert.match(gtinProblem('4,00638E+12'), /spreadsheet/);
    assert.equal(ssccProblem('106141412345678908'), null);
    assert.equal(containerProblem('CSQU3054383'), null);
    assert.match(containerProblem('CSQU3054384'), /should be 3/);
  });
});

describe('the registers of the packs', () => {
  test('a catalogue: line and column, never the cell; the right one is clean; nothing to read is not clean', async () => {
    const bad = await check('retail-consumer', 'catalogue', 'prodotti.csv', 'Codice;Nome;EAN;Prezzo\nA1;Tazza;4006381333931;12,00 €\nA1;SEGRETO;4006381333932;gratis\n');
    assert.equal(bad.code, 1);
    assert.match(bad.out, /prodotti\.csv:3 {2}sku: is the same as on line 2/);
    assert.match(bad.out, /gtin: the check digit/);
    assert.match(bad.out, /price: is not an amount/);
    assert.doesNotMatch(bad.out, /SEGRETO/);
    assert.equal((await check('retail-consumer', 'catalogue', 'p.csv', 'sku,title,gtin,price\nA1,Cup,4006381333931,12\n')).code, 0);
    for (const empty of ['', 'sku,title,gtin\n', '[]']) assert.equal((await check('retail-consumer', 'catalogue', empty === '[]' ? 'p.json' : 'p.csv', empty)).code, 2, empty);
    assert.match((await check('retail-consumer', 'catalogue', 'p.csv', 'colour\nred\n')).out, /no column for "sku"/);
  });
  test('a price history: the earlier price must have been a price of that product, currencies stay apart', async () => {
    const r = await check('retail-consumer', 'price-provenance', 'storico-prezzi.csv', 'codice;prezzo;dal;prezzo precedente\nA;10 €;01/02/2026;20 €\nA;20 €;01/01/2026;\nB;10 €;01/02/2026;30 €\nB;30 $;01/01/2026;\n');
    assert.equal(r.code, 1);
    assert.match(r.out, /:4 {2}previous: no other line/);
    assert.doesNotMatch(r.out, /:2 {2}previous/);
    assert.match(r.out, /EUR, USD/);
  });
  test('lots: one step back, one step forward, circles, and what to call back', async () => {
    const lots = 'lotto;lotti materie prime;fornitore\nF1;;Mulino\nP1;F1, F9;\nP2;P1;\nX;;\n';
    const r = await check('agriculture-food', 'lots', 'lotti.csv', lots);
    assert.equal(r.code, 1);
    assert.match(r.out, /:3 {2}inputs: uses a lot that is on no line: "F9"/);
    assert.match(r.out, /:5 {2}supplier: neither/);
    const root = project([], { 'lotti.csv': lots }, { repo: false });
    assert.match((await run(root, ['lot', 'lotti.csv', 'F1'])).out, /P1, P2/);
    assert.equal((await run(root, ['lot', 'lotti.csv', 'none'])).code, 2);
    assert.match((await check('agriculture-food', 'lots', 'l.csv', 'lot,input lots\nA,B\nB,A\n')).out, /made from itself/);
  });
  test('an unknown pack, record or file is not measured, and names what exists', async () => {
    const root = project([], {}, { repo: false });
    assert.match((await run(root, ['check', 'nope', 'x', 'y'])).out, /could-not-measure: no installed plugin/);
    assert.match((await run(root, ['check', 'media', 'x', 'y'])).out, /It has: /);
    assert.equal((await run(root, ['check', 'retail-consumer', 'catalogue', '../../etc/passwd'])).code, 2);
  });
});
