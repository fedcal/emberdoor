/** REQ-K410B-024: every audience hears the figures and the dates of the fact sheet, in English and in Italian. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { figures, says } from '../lib/figures.mjs';
import { project } from './helpers.mjs';

const FACTS = '# Move of the office\n\n- Moves on 2027-03-01\n- Cost: EUR 12,000\n- 8% of desks go\n- 140 people, floor B2, from 09:30\n- Owner: Ada Rossi\n';
const run = (text, { facts = FACTS, config = { business: { commsVariants: ['comms/*.md'] } }, argv = ['--facts', 'facts.md'] } = {}) => project({ files: { 'facts.md': facts, 'comms/staff.md': text }, config }).script('comms-check.mjs', ...argv);
const said = (r) => r.findings.map((f) => /says (.*), and/.exec(f.message)[1]);

test('a variant with a date that is not in the fact sheet exits 1 and names the line', () => {
  const r = run('Hello all.\nWe move on 2 March 2027.\n');
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings, [{ rule: 'date-not-in-facts', message: 'comms/staff.md:2 says 2 March 2027, and the fact sheet does not' }]);
});

test('the same facts pass however they are written', () => {
  for (const text of ['We move on March 1st, 2027. It costs €12,000.', 'Il trasloco è il 1 marzo 2027 e costa 12.000 €.', 'Si parte il 01/03/2027: 12.000,00 euro, 8 per cento delle scrivanie.', '1. In March 2027, 140 people move to floor B2 at 09:30.', 'Il 1° marzo, 12 mila euro.', 'It costs 12k EUR in 2027.']) {
    const r = run(text);
    assert.deepEqual([r.code, r.findings], [0, []], text);
  }
});

test('another figure, another currency, a share for a number', () => {
  assert.deepEqual(said(run('Costa 12.500 €, cioè $12,000, per 8 persone e il 140%.')), ['12.500 €', '$12,000', '8', '140%']);
  assert.deepEqual(said(run('Version 0.3.9 goes to floor B3 on 03/01/2027.')).sort(), ['0.3.9', '03/01/2027', 'B3']);
});

test('no fact sheet, an empty one, or no variant is 2', () => {
  assert.equal(run('x', { argv: ['--facts', 'none.md'] }).code, 2);
  assert.equal(run('x', { argv: [] }).code, 2);
  assert.equal(run('x', { facts: 'We are moving.' }).code, 2);
  assert.equal(run('x', { config: {} }).code, 2);
  assert.equal(run('x', { config: { business: { commsVariants: ['mail/*.md'] } } }).code, 2);
  assert.equal(run('x', { config: { business: { commsVariants: ['../*.md'] } } }).code, 2);
  assert.equal(run('We move on 2 March.', { config: {}, argv: ['--facts', 'facts.md', '--variants', 'comms/staff.md'] }).code, 1);
});

test('a text may say less than the sheet, never more', () => {
  const sheet = figures('In March 2027, about 1.500 people');
  const one = (t) => says(sheet, figures(t)[0]);
  assert.equal(one('1 March 2027'), false, 'the sheet has no day');
  assert.equal(one('marzo 2027'), true);
  assert.equal(one('1500'), true);
  assert.equal(one('1,500'), true);
  assert.equal(one('15000'), false);
  assert.deepEqual(figures('see https://example.org/2027/99 now'), []);
  assert.equal(figures('1.2 million')[0].readings[0], 1_200_000);
});

test('a month followed by a share, an amount or a number above 31 is no day', () => {
  const read = (t) => figures(t).map((f) => (f.kind === 'date' ? [f.day, f.month, f.year] : `${f.readings[0]}${f.unit ?? ''}`));
  assert.deepEqual(read('In December 35% left'), ['35%']);
  assert.deepEqual(read('A marzo 12 per cento'), ['12%']);
  assert.deepEqual(read('In March 12,000 left'), ['12000']);
  assert.deepEqual(read('In March 12 EUR'), ['12EUR']);
  assert.deepEqual(read('In March 12 million'), ['12000000']);
  assert.deepEqual(read('In December 45 people'), ['45']);
  assert.deepEqual(read('In March 4500 people'), ['4500']);
  assert.deepEqual(read('On 12 March 4500 people'), [[12, 3, null], '4500']);
  assert.deepEqual(read('March 12, 2027;\n12 marzo 2027;\nMarch 2027;\n1° marzo;\nMarch 1st.'), [[12, 3, 2027], [12, 3, 2027], [null, 3, 2027], [1, 3, null], [1, 3, null]]);
});

test('a date followed by an amount keeps its year, and the amount its currency', () => {
  const facts = 'Starts on 12 March 2027\nPrice: EUR 49 a month\n';
  for (const text of ['From 12 March 2027 €49 a month.', 'Dal 12 marzo 2027 € 49 al mese.', 'From March 2027 EUR 49 a month.', 'From March 12 €49 a month.']) {
    const r = run(text, { facts });
    assert.deepEqual([r.code, r.findings], [0, []], text);
  }
  assert.deepEqual(said(run('From 12 March 2026 €59 a month.', { facts })).sort(), ['12 March 2026', '€59']);
});
