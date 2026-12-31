/** The UK pack: digital links from the records to the return, and the announced roadmap (M21). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { kernel } from '../lib/kernel.mjs';
import { month, PLUGIN } from './helpers.mjs';

const pack = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'packs', 'uk-tax.json'), 'utf8'));
const ON = ['--on', '2027-01-20'];
function chain(change = (rows) => rows, on = ON) {
  const m = month('uk-chain');
  m.put('records-chain', change(m.rows('records-chain')));
  return m.run('check-records-chain.mjs', ...on);
}
const set = (id, change) => (rows) => rows.map((r) => (r.id === id ? { ...r, ...change } : r));

test('a chain with every transfer linked: 0; what is typed at the first capture is allowed', () => {
  const r = chain();
  assert.equal(r.exit, 0, r.said);
});

test('a total of the spreadsheet retyped into the filing software: 1, and copy and paste is no better', () => {
  for (const method of ['typed', 'copy-and-paste']) {
    const r = chain(set('sheet-to-bridge', { method }));
    assert.equal(r.exit, 1, method);
    assert.deepEqual(r.rules, ['manual-step']);
    assert.equal(r.report.findings[0].at, 'step sheet-to-bridge');
    assert.match(r.report.findings[0].message, /VAT sheet to Filing software/);
  }
});

test('every method the notice accepts passes, and every one it refuses does not', () => {
  const { digitalMethods, manualMethods } = pack.data.recordsChain;
  assert.equal(digitalMethods.length, 6);
  for (const { id } of digitalMethods) assert.equal(chain(set('ledger-to-sheet', { method: id })).exit, 0, id);
  for (const { id } of manualMethods) assert.equal(chain(set('ledger-to-sheet', { method: id })).exit, 1, id);
});

test('every break of the chain is reported, not only the first', () => {
  const r = chain((rows) => set('ledger-to-sheet', { method: 'typed' })(set('sheet-to-bridge', { method: 'typed' })(rows)));
  assert.deepEqual(r.rules, ['manual-step', 'manual-step']);
});

test('a return that is not sent through an API: 1', () => {
  assert.deepEqual(chain(set('return-out', { method: 'typed' })).rules, ['not-sent-by-api']);
});

test('a step nobody wrote down: 1, from both sides', () => {
  const r = chain((rows) => rows.filter((x) => x.id !== 'sheet-to-bridge'));
  assert.equal(r.exit, 1);
  assert.deepEqual([...new Set(r.rules)], ['link-missing']);
  assert.match(r.said, /nothing in this list brings a figure to Filing software/);
  assert.match(r.said, /no step takes it on to the return/);
});

test('a circle in the chain ends the check, and does not hang it', () => {
  const r = chain((rows) => [...rows.filter((x) => x.id !== 'sheet-to-bridge'), { id: 'back', step: 'transfer', from: 'VAT sheet', to: 'Sales ledger', method: 'api', carries: 'Totals' }]);
  assert.equal(r.exit, 1);
});

test('no register, no submission, or a method nobody described: 2', () => {
  const m = month('uk-chain');
  m.remove('records-chain.json');
  assert.equal(m.run('check-records-chain.mjs', ...ON).exit, 2);
  assert.equal(chain((rows) => rows.filter((x) => x.step !== 'submission')).exit, 2);
  assert.equal(chain(set('ledger-to-sheet', { method: 'other' })).exit, 2);
});

test('the announced requirement carries confidence medium and a day to look again, and is not called law', () => {
  const [entry] = pack.data.roadmap;
  assert.equal(entry.confidence, 'medium');
  assert.ok(kernel.isDate(entry.watch));
  assert.match(entry.why, /not yet law/);
  assert.match(chain().said, /Announced for 2029-04-01, confidence medium/);
  assert.match(chain(undefined, ['--on', '2027-04-02']).said, /The day to look again was 2027-04-01/);
});

test('the UK pack is no child of the EU pack, and expires', () => {
  assert.equal(pack.pack.parent, undefined);
  assert.ok(kernel.isDate(pack.data.readAgainBy['uk-tax']));
  assert.equal(chain(undefined, ['--on', '2028-01-01']).exit, 2);
});

test('GB is the same country', () => {
  const r = month('uk-chain').run('check-records-chain.mjs', '--jurisdiction', 'GB', ...ON);
  assert.equal(r.exit, 0, r.said);
});

test('a total typed from one program into the next and called a capture: 1', () => {
  const r = chain(set('sheet-to-bridge', { step: 'capture', method: 'typed' }));
  assert.equal(r.exit, 1, r.said);
  assert.deepEqual(r.rules, ['manual-step']);
  assert.match(r.report.findings[0].message, /VAT sheet to Filing software by typed.*not the first time/);
});

test('each step by hand that was accepted is named, and the answer does not call it a digital link', () => {
  const r = chain();
  assert.match(r.said, /By hand and accepted: sales-in, purchases-in \(capture, .*\); capital-goods \(adjustment, .*\)/);
  assert.match(r.said, /every step you described is a digital link, except the ones named as by hand/);
  const none = chain((rows) => rows.filter((x) => x.id !== 'capital-goods').map((x) => (x.step === 'capture' ? { ...x, method: 'api' } : x)));
  assert.equal(none.exit, 0, none.said);
  assert.doesNotMatch(none.said, /By hand and accepted/);
});

test('the check of invoices says that this pack lists nothing about them: 2', () => {
  const r = month('eu-invoices').run('check-invoice-rules.mjs', '--jurisdiction', 'uk', ...ON);
  assert.equal(r.exit, 2);
  assert.match(r.said, /lists nothing about the content of an invoice/);
});
