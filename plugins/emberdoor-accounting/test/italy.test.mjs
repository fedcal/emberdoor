/** The Italian pack: format versions by date, and generated is not issued (M20). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { kernel } from '../lib/kernel.mjs';
import { openTaxPack } from '../lib/tax-packs.mjs';
import { month, PLUGIN, tempDir } from './helpers.mjs';

const pack = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'packs', 'it-tax.json'), 'utf8'));
const IT = ['--jurisdiction', 'it', '--on', '2027-01-20'];
/** The complete EU rows, planned for a day in Italy. */
function planned(plannedOn, more = {}) {
  const m = month('eu-invoices');
  m.put('invoice-intents', m.rows('invoice-intents').map((r) => ({ customerTaxId: 'IT00000000000', ...r, number: r.number.replace('2026', plannedOn.slice(0, 4)), plannedOn, suppliedOn: plannedOn, ...more })));
  m.edit('tax-rates.json', '"xx"', '"it"');
  return m;
}
const rules = (m) => m.run('check-invoice-rules.mjs', ...IT);

const MODEL = [
  { id: 'Draft', event: 'written', countsAsIssued: false, seenIn: 'screen' },
  { id: 'Generated', event: 'generated', countsAsIssued: false, seenIn: 'screen' },
  { id: 'Sent', event: 'sent', countsAsIssued: false, seenIn: 'screen' },
  { id: 'Delivered', event: 'delivered', countsAsIssued: true, seenIn: 'screen' },
  { id: 'Made available', event: 'not-delivered', countsAsIssued: true, seenIn: 'screen' },
  { id: 'Rejected', event: 'rejected', countsAsIssued: false, seenIn: 'screen' },
];
function statuses(change = (rows) => rows, args = IT) {
  const m = month('eu-invoices');
  m.put('invoice-statuses', change(MODEL));
  return m.run('check-invoice-statuses.mjs', ...args);
}
const counts = (id, countsAsIssued) => (rows) => rows.map((r) => (r.id === id ? { ...r, countsAsIssued } : r));

test('the Italian pack inherits the EU list and adds its own', () => {
  const { data, pack: resolved, unmeasured } = openTaxPack(tempDir(), { jurisdiction: 'it', on: '2027-01-20' });
  assert.deepEqual(unmeasured, []);
  assert.deepEqual(resolved.chain, ['tax/eu-tax', 'tax/it-tax']);
  assert.ok(data.invoice.requiredFields.length > 10);
  assert.equal(data.einvoicing.issuedWhen, 'on transmission to SdI');
  assert.equal(data.einvoicing.rejectionModel.countsAsIssued, false);
});

test('the day decides the schema version, on both sides of the change', () => {
  for (const [day, schema] of [['2025-04-01', '1.2.3'], ['2027-01-10', '1.2.3'], ['2027-01-11', '1.2.4'], ['2030-01-01', '1.2.4']]) {
    const m = planned(day);
    const r = rules(m);
    assert.equal(r.exit, 0, r.said);
    assert.match(r.said, new RegExp(`2 rows: FatturaPA specification 1\\.[45], schema ${schema.replaceAll('.', '\\.')} `), day);
  }
});

test('a day outside every window: 2', () => {
  const r = rules(planned('2025-03-31'));
  assert.equal(r.exit, 2);
  assert.match(r.said, /no version of FatturaPA is listed for 2025-03-31/);
});

test('the day of transmission counts, and a row near the change says so', () => {
  assert.match(rules(planned('2027-01-05')).said, /if it is transmitted after 2027-01-10, another version applies/);
  const sent = rules(planned('2027-01-05', { transmitOn: '2027-01-12' }));
  assert.match(sent.said, /schema 1\.2\.4/);
  assert.doesNotMatch(sent.said, /schema 1\.2\.3/);
});

test('one version written into the program for every day: 1 after the change', () => {
  assert.equal(rules(planned('2026-12-01', { formatVersion: '1.2.3' })).exit, 0);
  const r = rules(planned('2027-01-11', { formatVersion: '1.2.3' }));
  assert.equal(r.exit, 1);
  assert.deepEqual([...new Set(r.rules)], ['wrong-format-version']);
});

test('the Italian wording of a mention passes', () => {
  assert.equal(rules(planned('2026-12-01', { mentions: ['inversione contabile'] })).exit, 0);
});

test('statuses that wait for the receipt: 0', () => {
  const r = statuses();
  assert.equal(r.exit, 0, r.said);
});

test('a status that counts as issued before the SdI accepted it, or after a rejection: 1', () => {
  for (const id of ['Generated', 'Sent', 'Rejected']) {
    const r = statuses(counts(id, true));
    assert.equal(r.exit, 1, id);
    assert.deepEqual(r.rules, ['issued-too-early'], id);
    assert.equal(r.report.findings[0].at, `status ${id}`);
  }
});

test('an invoice made available counts as issued, and a rejection needs a status', () => {
  assert.deepEqual(statuses(counts('Made available', false)).rules, ['issued-not-counted']);
  assert.deepEqual(statuses((rows) => rows.filter((r) => r.id !== 'Rejected')).rules, ['no-status-for-it']);
});

test('no register, no receipt in the model, or a pack without the rule: 2', () => {
  assert.equal(month('eu-invoices').run('check-invoice-statuses.mjs', ...IT).exit, 2);
  assert.equal(statuses((rows) => rows.filter((r) => !/deliver/.test(r.event))).exit, 2);
  assert.equal(statuses(undefined, ['--jurisdiction', 'eu', '--on', '2027-01-20']).exit, 2);
});

test('the research gaps stand in the verificationRequired sentence', () => {
  const said = pack.pack.verificationRequired;
  for (const gap of [/Codice civile/, /Normattiva was unreadable/, /OIC 34 is \[UNVERIFIED\]/, /derogation for the SdI is open \(K-05\)/]) assert.match(said, gap);
});

test('every window has a source with a day, and the windows neither overlap nor leave a hole', () => {
  const { schemas } = pack.data.einvoicing;
  for (const s of schemas) assert.ok(s.sources.every((x) => kernel.isDate(x.checkedOn)), s.id);
  for (let i = 1; i < schemas.length; i += 1) assert.equal(Date.parse(schemas[i].from) - Date.parse(schemas[i - 1].to), 86_400_000);
});

test('a pack that does not load says so, and is not called a missing one', () => {
  const packsDir = tempDir();
  fs.writeFileSync(path.join(packsDir, 'it-tax.json'), JSON.stringify({ ...pack, pack: { ...pack.pack, scope: '' } }));
  const [said] = openTaxPack(tempDir(), { jurisdiction: 'it', packsDir }).unmeasured;
  assert.match(said, /it-tax cannot be used/);
  assert.doesNotMatch(said, /not covered/);
});

/** The Italian rows with only the first changed. */
function first(change, plannedOn = '2027-01-15') {
  const m = planned(plannedOn);
  m.put('invoice-intents', m.rows('invoice-intents').map((r, i) => (i === 0 ? { ...r, ...change } : r)));
  return rules(m);
}

test('Italy asks every invoice for the VAT number or the codice fiscale of the customer: Art. 72(2)(f)', () => {
  const none = first({ customerTaxId: '' });
  assert.equal(none.exit, 1, none.said);
  assert.deepEqual(none.rules, ['missing-detail']);
  assert.match(none.report.findings[0].message, /customerTaxId is empty\. Art\. 72\(2\)\(f\).*codice fiscale of a private customer/);
  assert.equal(first({ customerTaxId: 'XXXXXX00X00X000X' }).exit, 0, 'the tax code of a private customer');
  assert.deepEqual(first({ customerTaxId: '', circumstances: ['exempt'], taxRate: '', taxRateSource: undefined, tax: '0.00', total: '100.00', taxNote: 'Operazione esente' }).rules, ['missing-detail']);
});

test('a customer for whom the article names no number has a word of its own, and the answer says so', () => {
  const r = first({ customerTaxId: '', circumstances: ['customer-without-number'] });
  assert.equal(r.exit, 0, r.said);
  assert.match(r.said, /1 row leaves customerTaxId empty because of customer-without-number: training\. .*for the adviser to confirm/);
  assert.match(first({ circumstances: ['customer-without-number'] }).said, /customer-without-number is written, and customerTaxId holds a number: training/);
});

test('a customer without a number cannot owe the tax or buy goods sent to another Member State: 1', () => {
  for (const word of ['customer-owes-tax', 'goods-to-another-member-state']) {
    const r = first({ customerTaxId: '', circumstances: ['customer-without-number', word], mentions: ['Inversione contabile'], taxRate: '', taxRateSource: undefined, tax: '0.00', total: '100.00', taxNote: 'To be confirmed' });
    assert.equal(r.exit, 1, word);
    assert.deepEqual(r.rules, ['circumstances-exclude-each-other'], word);
    assert.match(r.report.findings[0].message, new RegExp(`customer-without-number stands beside ${word}`));
    assert.match(r.report.findings[0].why, /Art\. 226\(4\)/);
  }
});

test('a list that Italy changes keeps every other entry of the EU list', () => {
  const eu = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'packs', 'eu-tax.json'), 'utf8')).data.invoice;
  const it = pack.data.invoice;
  for (const list of ['requiredFields', 'circumstances']) for (const { id } of eu[list]) assert.ok(it[list].some((x) => x.id === id), id);
  const words = it.circumstances.map((c) => c.id);
  for (const x of [...it.requiredFields.flatMap((f) => [...(f.whenAny ?? []), ...(f.unlessAny ?? [])]), ...it.mandatoryMentions.map((m) => m.when)]) assert.ok(words.includes(x), x);
});

test('the letters of Art. 72(2) that are not compared are named in the scope', () => {
  for (const said of [/permanent establishment/, /Article 72\(2\)\(c\) and \(e\)/, /discount or bonus/, /\(i\) and \(l\)/]) assert.match(pack.pack.scope, said);
});

test('written for the supplier needs an annotation in free words, and autofatturazione is for a duty of the customer', () => {
  const none = first({ circumstances: ['customer-issues-invoice'] });
  assert.deepEqual(none.rules, ['missing-mention']);
  assert.match(none.report.findings[0].message, /Art\. 72\(2\)\(o\)/);
  const own = first({ circumstances: ['customer-issues-invoice'], mentions: ['Emessa dal cliente per conto del fornitore'] });
  assert.equal(own.exit, 0, own.said);
  assert.match(own.said, /words of this annotation were not compared/);
  assert.deepEqual(first({ circumstances: ['customer-must-issue-invoice'] }).rules, ['missing-mention']);
  assert.equal(first({ circumstances: ['customer-must-issue-invoice'], mentions: ['Autofatturazione'] }).exit, 0);
});

test('more than twelve days between the supply and the invoice: a note, because later days exist', () => {
  assert.doesNotMatch(first({ suppliedOn: '2027-01-03' }).said, /days from suppliedOn/);
  const late = first({ suppliedOn: '2027-01-02' });
  assert.equal(late.exit, 0, late.said);
  assert.match(late.said, /invoice 2027-1 {2}training: 13 days from suppliedOn to plannedOn\. Art\. 72\(4\): within twelve days/);
  assert.match(first({ suppliedOn: '2027-01-03', transmitOn: '2027-01-16' }).said, /13 days from suppliedOn to transmitOn/);
});

test('an invoice before the Testo unico applies is told that the older text was not read', () => {
  assert.match(rules(planned('2026-12-31')).said, /2 rows are planned before 2027-01-01.*Article 21.*was not read/);
  assert.doesNotMatch(rules(planned('2027-01-01')).said, /planned before/);
});
