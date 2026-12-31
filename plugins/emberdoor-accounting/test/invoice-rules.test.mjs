/** check-invoice-rules.mjs with the EU pack, on test/fixtures/eu-invoices (M19). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { kernel } from '../lib/kernel.mjs';
import { openTaxPack } from '../lib/tax-packs.mjs';
import { month, PLUGIN, tempDir } from './helpers.mjs';

const ON = ['--on', '2026-01-20'];
const check = (m, ...more) => m.run('check-invoice-rules.mjs', ...ON, ...more);
const rowsOf = (m) => m.rows('invoice-intents');
/** The clean project with one row changed: 0 is taxed, 1 has the tax owed by the customer. */
function changed(index, change) {
  const m = month('eu-invoices');
  m.put('invoice-intents', rowsOf(m).map((r, i) => (i === index ? { ...r, ...change } : r)));
  return m;
}
const pack = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'packs', 'eu-tax.json'), 'utf8'));

/** Every object with an id or an article in the data block is an entry somebody copied from a source. */
function entries(value, at = 'data') {
  if (Array.isArray(value)) return value.flatMap((v, i) => entries(v, `${at}[${i}]`));
  if (!kernel.isObject(value)) return [];
  const own = 'id' in value || 'article' in value || 'rule' in value ? [[at, value]] : [];
  return [...own, ...Object.entries(value).filter(([k]) => k !== 'sources').flatMap(([k, v]) => entries(v, `${at}.${k}`))];
}

test('the EU pack loads as pack.v2, and every control and data entry leads to a source with the day it was read', () => {
  const loaded = kernel.loadPacks({ sources: [{ plugin: 'emberdoor-accounting', root: PLUGIN, packsDir: path.join(PLUGIN, 'packs') }] });
  assert.deepEqual(loaded.problems, []);
  assert.equal(pack.schema, 'pack.v2');
  assert.equal(pack.pack.kind, 'tax');
  const read = new Map(pack.pack.sources.map((s) => [s.instrument, s]));
  for (const c of pack.controls) assert.ok(kernel.isDate(read.get(c.instrument)?.checkedOn), c.controlId);
  const all = entries(pack.data);
  assert.ok(all.length > 30, `only ${all.length} entries were looked at`);
  for (const [at, e] of all) {
    assert.ok(Array.isArray(e.sources) && e.sources.length > 0, `${at} has no sources`);
    for (const s of e.sources) assert.ok(/^https:/.test(s.url) && kernel.isDate(s.checkedOn), at);
  }
  for (const c of pack.changes) assert.ok(kernel.isDate(c.sourceDate) && /^https:/.test(c.source));
});

test('the pack lists the 18 points of Article 226, each as a detail or as a mention', () => {
  const points = [...pack.data.invoice.requiredFields, ...pack.data.invoice.mandatoryMentions].map((e) => /\((\w+)\)$/.exec(e.article)[1]);
  assert.deepEqual([...new Set(points)].sort(), ['1', '10', '10a', '11', '11a', '12', '13', '14', '15', '2', '3', '4', '5', '6', '7', '7a', '8', '9'].sort());
});

test('every field the pack asks for is a field of the register, and every condition is one of its circumstances', () => {
  const fields = Object.keys(JSON.parse(fs.readFileSync(path.join(PLUGIN, 'registers', 'invoice-intents.json'), 'utf8')).fields);
  const { requiredFields, mandatoryMentions, circumstances } = pack.data.invoice;
  const known = circumstances.map((c) => c.id);
  for (const f of requiredFields) {
    for (const name of f.fields) assert.ok(fields.includes(name), name);
    for (const c of [...(f.whenAny ?? []), ...(f.unlessAny ?? [])]) assert.ok(known.includes(c), c);
  }
  for (const m of mandatoryMentions) assert.ok(known.includes(m.when), m.when);
});

test('no rate is shipped', () => {
  assert.equal(/"[^"]*(rate|percent)[^"]*"\s*:\s*"?[0-9]/i.test(JSON.stringify(pack.data)), false);
  assert.equal(pack.rateTableSource.kind, 'authority');
});

test('complete rows: 0, with the pack and the day its sources were read', () => {
  const r = check(month('eu-invoices'));
  assert.equal(r.exit, 0, r.said);
  assert.match(r.said, /tax pack eu-tax/);
  assert.match(r.said, /read on 2026-12-31/);
});

test('a missing detail: 1, with the point of the article', () => {
  for (const field of ['issuerTaxId', 'issuerAddress', 'customerAddress', 'quantity', 'unitPrice']) {
    const r = check(changed(0, { [field]: '' }));
    assert.equal(r.exit, 1, field);
    assert.deepEqual(r.rules, ['missing-detail'], field);
    assert.match(r.report.findings[0].message, new RegExp(`${field} is empty\\. Art\\. 226`));
  }
});

test('the tax number of the customer is asked for when the customer owes the tax, and not otherwise', () => {
  assert.deepEqual(check(changed(1, { customerTaxId: '' })).rules, ['missing-detail']);
  assert.equal(check(changed(0, { customerTaxId: '' })).exit, 0);
});

test('the mention "Reverse charge" missing when the customer owes the tax: 1; another official language passes', () => {
  const none = check(changed(1, { mentions: [], taxNote: 'To be confirmed' }));
  assert.equal(none.exit, 1);
  assert.deepEqual(none.rules, ['missing-mention']);
  assert.match(none.report.findings[0].message, /Reverse charge.*226\(11a\)/);
  assert.equal(check(changed(1, { mentions: ['Inversione contabile'], taxNote: 'Article 196' })).exit, 0);
  assert.equal(check(changed(1, { mentions: ['Self-billing'], taxNote: 'Article 196' })).exit, 1);
});

test('the kind of dash and of apostrophe in a mention does not matter', () => {
  const m = changed(1, { circumstances: ['margin-collectors-items'], mentions: ['Margin scheme - Collector\u2019s items and antiques'] });
  assert.equal(check(m).exit, 0);
});

test('a hole in the numbers: 1, and the missing number is named', () => {
  const r = check(changed(1, { number: '2026-4' }));
  assert.equal(r.exit, 1);
  assert.deepEqual(r.rules, ['number-gap']);
  assert.match(r.report.findings[0].message, /from 1 to 4, and 2 to 3 is not here/);
});

test('a new year or another series starts a count of its own', () => {
  assert.equal(check(changed(1, { number: '2027-9', plannedOn: '2027-01-15', suppliedOn: '2027-01-14' })).exit, 0);
  assert.equal(check(changed(1, { number: '2026-9', series: 'B' })).exit, 0);
});

test('two parts of the number that change: 2, because nobody can see which one counts', () => {
  const r = check(changed(1, { number: '7-2' }));
  assert.equal(r.exit, 0, 'another text around the digits, or a year, is another count');
  const m = changed(0, { number: '3-1' });
  m.put('invoice-intents', rowsOf(m).map((row, i) => (i === 1 ? { ...row, number: '4-2' } : row)));
  const both = check(m);
  assert.equal(both.exit, 2);
  assert.match(both.said, /more than one part/);
});

test('a duplicate of issuer, number and date: 1', () => {
  const m = month('eu-invoices');
  m.put('invoice-intents', [...rowsOf(m), { ...rowsOf(m)[0], id: 'again' }]);
  const r = check(m);
  assert.equal(r.exit, 1);
  assert.ok(r.rules.includes('same-number-twice'));
});

test('an empty rate: 2 with no table, 1 with a table for that day, 2 when the table starts later', () => {
  const empty = { taxRate: '', taxRateSource: undefined };
  const none = changed(0, empty);
  none.remove('tax-rates.json');
  const r = check(none);
  assert.equal(r.exit, 2);
  assert.match(r.said, /taxRate is empty/);
  const listed = check(changed(0, empty));
  assert.equal(listed.exit, 1);
  assert.deepEqual(listed.rules, ['missing-detail']);
  const later = changed(0, empty);
  later.edit('tax-rates.json', '2025-01-01', '2026-01-15');
  assert.equal(check(later).exit, 2, 'the rate starts the day after the supply');
  const thatDay = changed(0, empty);
  thatDay.edit('tax-rates.json', '2025-01-01', '2026-01-14');
  assert.equal(check(thatDay).exit, 1, 'the first day belongs to the rate');
});

test('a rate that is not in the table: 1; "200.00" is the same rate as "200"', () => {
  assert.deepEqual(check(changed(0, { taxRate: '20' })).rules, ['rate-not-in-table']);
  assert.equal(check(changed(0, { taxRate: '200.00' })).exit, 0);
});

test('nobody said what is special about the sale: 2, never a pass; a word the pack does not know: 1', () => {
  const r = check(changed(0, { circumstances: [] }));
  assert.equal(r.exit, 2);
  assert.match(r.said, /circumstances is empty/);
  assert.deepEqual(check(changed(0, { circumstances: ['reverse-charge'] })).rules, ['unknown-circumstance']);
  assert.deepEqual(check(changed(0, { circumstances: ['none', 'exempt'] })).rules, ['unknown-circumstance']);
});

test('a jurisdiction with no pack is said to be not covered: 2; so is no jurisdiction at all', () => {
  const r = check(month('eu-invoices'), '--jurisdiction', 'ch');
  assert.equal(r.exit, 2);
  assert.match(r.report.unmeasured.join(), /not covered: no tax pack for CH: none of its rules was checked\. No tax pack covers CH, so no rule of CH was checked/, 'in the words of the kernel');
  assert.equal(r.report.notes.filter((n) => /^ask an adviser there: .*CH.*\?$/.test(n)).length, 4, 'the questions, and no analysis');
  assert.deepEqual(r.rules.filter((rule) => rule !== 'missing-detail'), r.rules, 'no rule of another country was used');
  const india = check(month('eu-invoices'), '--jurisdiction', 'IN');
  assert.equal(india.exit, 2);
  assert.match(india.said, /no tax pack for IN/);
  const m = month('eu-invoices');
  m.config({ version: 1 });
  assert.equal(check(m).exit, 2);
});

test('a pack whose day to be read again has passed is not used: 2; on that day it still is', () => {
  const by = pack.data.readAgainBy['eu-tax'];
  const at = (on) => openTaxPack(tempDir(), { jurisdiction: 'eu', on });
  assert.deepEqual(at(by).unmeasured, []);
  assert.match(at('2099-01-01').unmeasured[0], /had to be read again by/);
});

test('a clean answer never says that an invoice is valid or correct', () => {
  const { out } = month('eu-invoices').say('check-invoice-rules.mjs', ...ON);
  assert.match(out, /does not say that an invoice is valid/);
  assert.doesNotMatch(out, /\b(compliant|certified|approved)\b/i);
});

test('tax on a sale where the customer owes it, or that is exempt: 1, and Article 203 is named', () => {
  for (const circumstance of ['customer-owes-tax', 'exempt', 'goods-to-another-member-state']) {
    const r = check(changed(1, { circumstances: [circumstance], tax: '22.00', total: '122.00' }));
    assert.equal(r.exit, 1, circumstance);
    assert.deepEqual(r.rules, ['tax-where-none-is-due'], circumstance);
    assert.match(r.report.findings[0].message, new RegExp(`tax is 22\\.00, and circumstances says ${circumstance}`));
    assert.match(r.report.findings[0].why, /Art\. 203/);
  }
});

test('tax that does not follow from net and rate: one cent apart passes, two do not, unless you accept more', () => {
  const tax = (value, total) => changed(0, { tax: value, total });
  assert.equal(check(tax('200.01', '300.01')).exit, 0);
  const off = check(tax('200.02', '300.02'));
  assert.equal(off.exit, 1);
  assert.deepEqual(off.rules, ['tax-differs-from-rate']);
  assert.match(off.report.findings[0].message, /tax is 200\.02, and 200 percent of 100\.00 is 200\.00/);
  const accept = (invoiceTax) => {
    const m = tax('200.05', '300.05');
    m.config({ version: 1, accounting: { jurisdiction: 'eu', tolerances: { invoiceTax } } });
    return check(m);
  };
  assert.equal(accept('0.05').exit, 0);
  assert.equal(accept('0.04').exit, 1);
  assert.match(accept('0.05').said, /accepted because accounting\.tolerances\.invoiceTax is 0\.05: training/);
  const unreadable = accept('five cents');
  assert.equal(unreadable.exit, 2);
  assert.match(unreadable.said, /accounting\.tolerances\.invoiceTax/);
});

test('a rate with decimals and a credit note are worked out exactly', () => {
  const rated = (taxRate, net, tax, total) => {
    const m = changed(0, { taxRate, net, tax, total });
    m.edit('tax-rates.json', '"200"', `"${taxRate}"`);
    return check(m);
  };
  assert.equal(rated('5.5', '-99.99', '-5.50', '-105.49').exit, 0);
  assert.deepEqual(rated('5.5', '-99.99', '5.50', '-94.49').rules, ['tax-differs-from-rate']);
});

test('a sentence that denies the reverse charge is not the mention', () => {
  assert.deepEqual(check(changed(1, { mentions: [], taxNote: 'No reverse charge applies here' })).rules, ['missing-mention']);
  assert.equal(check(changed(1, { mentions: [], taxNote: 'Article 196. Reverse charge.' })).exit, 0);
  for (const taxNote of ['Reverse charge - Art. 196', 'Inversione contabile art. 17 comma 6']) assert.equal(check(changed(1, { mentions: [], taxNote })).exit, 0, taxNote);
  const denied = check(changed(1, { mentions: [], taxNote: 'Reverse charge - not applicable' }));
  assert.deepEqual(denied.rules, ['missing-mention']);
  assert.match(denied.report.findings[0].why, /Write it in mentions/);
});

test('an accepted difference smaller than the currency can show leaves one smallest unit, and stops nothing', () => {
  const yen = (tax, total) => {
    const m = changed(0, { currency: 'JPY', decimals: 0, net: '100', unitPrice: '50', tax, total });
    m.config({ version: 1, accounting: { jurisdiction: 'eu', tolerances: { invoiceTax: '0.20' } } });
    return check(m);
  };
  assert.equal(yen('201', '301').exit, 0, yen('201', '301').said);
  assert.deepEqual(yen('202', '302').rules, ['tax-differs-from-rate']);
});

test('a rate on a sale without tax is said, and named', () => {
  const source = { title: 'Invented table', url: 'https://example.org/rates', checkedOn: '2026-01-02' };
  const r = check(changed(1, { taxRate: '200', taxRateSource: source }));
  assert.equal(r.exit, 0, r.said);
  assert.match(r.said, /taxRate is filled in, and circumstances says that no tax is charged: training-abroad/);
  assert.doesNotMatch(check(changed(1, { taxRate: '0', taxRateSource: source })).said, /no tax is charged:/);
});

test('capitals in the name of the issuer do not start another count, and a finding does not print the name', () => {
  const r = check(changed(1, { number: '2026-4', issuer: 'EXAMPLE TRAINING' }));
  assert.deepEqual(r.rules, ['number-gap']);
  assert.match(r.report.findings[0].at, /series of invoice 2026-1/);
  assert.doesNotMatch(JSON.stringify(r.report.findings), /example training/i);
});

test('with the EU list, the country of the rates is said, because nothing here knows the Member States', () => {
  const m = month('eu-invoices');
  m.edit('tax-rates.json', '"xx"', '"gb"');
  assert.match(check(m).said, /Your table holds rates of gb\. Whether that is the right Member State for the sale was not compared/);
});

test('the scope names Article 226a, which lets some sellers leave details out', () => assert.match(pack.pack.scope, /226a/));

const DOCS = path.join(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs');
for (const lang of ['en', 'it']) {
  test(`every word the how-to page gives for circumstances is one the check takes (${lang})`, { skip: !fs.existsSync(DOCS) && 'an installed copy' }, () => {
    const page = fs.readFileSync(path.join(DOCS, lang, 'how-to', 'prepare-invoices-and-tax-facts.md'), 'utf8');
    const step = /^1\. [^\n]*invoice-intents[\s\S]*?^2\. /m.exec(page)[0];
    const words = [...step.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((w) => !['invoice-intents', 'circumstances', 'none', 'customerTaxId'].includes(w));
    const italian = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'packs', 'it-tax.json'), 'utf8')).data.invoice.circumstances.map((c) => c.id);
    for (const c of italian) assert.ok(words.includes(c), `${c} is not on the page`);
    for (const w of words) assert.ok(italian.includes(w), `${w} is refused by the check`);
  });
}

test('with the EU list, rates of two countries in the table are said to be mixed', () => {
  const m = month('eu-invoices');
  const [rate] = m.rows('tax-rates');
  m.put('tax-rates', [rate, { ...rate, id: 'other', jurisdiction: 'yy' }]);
  assert.match(m.run('check-invoice-rules.mjs', '--jurisdiction', 'eu', '--on', '2026-12-31').said, /holds rates of xx, yy, and a rate of any of them was accepted/);
});
