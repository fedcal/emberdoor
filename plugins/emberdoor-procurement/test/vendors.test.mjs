/** Vendors, renewals, data agreements, spend and service credits (M29, REQ-K410B-033), through the shipped commands. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { namedIn } from '../scripts/dpa-check.mjs';
import { description, project } from './helpers.mjs';

const ON = '2026-12-31';
const MAIL = description('vendors.json').example[0];
const HOST = { ...MAIL, id: 'example-host', name: 'Example Hosting SA', alsoKnownAs: [], category: 'hosting' };
const TERM = description('service-terms').example[0];
const without = (row, ...fields) => Object.fromEntries(Object.entries(row).filter(([k]) => !fields.includes(k)));
const rules = (r) => r.findings.map((f) => f.rule).sort();
const vendors = (...rows) => project({ rows: { vendors: rows } }).check('vendors', ON);

test('a renewal inside its own notice window is reported; a decision closes it', () => {
  const at = (renewsOn, more = {}) => vendors({ ...MAIL, renewsOn, ...more });
  assert.equal(at('2027-01-31').code, 0, '31 days ahead, the contract asks 30');
  assert.deepEqual(rules(at('2027-01-30')), ['inside-notice-window']);
  assert.deepEqual(rules(at('2027-01-31', { noticeDays: 31 })), ['inside-notice-window']);
  assert.equal(at('2027-01-30', { decision: 'renew', decidedBy: 'Ada Example', decidedOn: '2026-12-30', decisionFor: '2027-01-30' }).code, 0);
  const old = { decision: 'renew', decidedBy: 'Ada Example', decidedOn: '2024-12-30' };
  assert.deepEqual(rules(at('2027-01-30', { ...old, decisionFor: '2025-01-30' })), ['decision-for-another-term'], 'a decision of 2024 says nothing about 2027');
  assert.deepEqual(rules(at('2027-01-30', old)), ['decided-by-nobody'], 'the renewal it is about is not written');
  assert.deepEqual(rules(at('2026-12-30')), ['renewed-unseen']);
  assert.deepEqual(rules(vendors(without({ ...MAIL, renewsOn: '2027-01-30' }, 'noticeDays'))), ['renewal-without-notice']);
});

test('personal data needs an agreement and a list; owner and contract are always there', () => {
  assert.deepEqual(rules(vendors(without(MAIL, 'dpa'))), ['no-data-agreement']);
  assert.equal(vendors(without({ ...MAIL, personalData: false }, 'dpa', 'dpaOn', 'dataCategories')).code, 0);
  assert.deepEqual(rules(vendors(without(MAIL, 'owner', 'contract'))), ['missing-field', 'no-contract']);
});

test('vendors kept as a spreadsheet are the same register, and no vendors.csv exits 2', () => {
  const csv = 'id,name,category,owner,state,personalData,contract,renewsOn,noticeDays\nm,Example Mail Ltd,email,Ada Example,active,false,https://example.com/t,2027-01-15,30\n';
  assert.deepEqual(rules(project({ files: { '.emberdoor/registers/vendors.csv': csv } }).check('vendors', ON)), ['inside-notice-window']);
  assert.equal(project({}).check('vendors', ON).code, 2);
  for (const s of [['dpa-check.mjs', '--document', 'p.md'], ['vendor-score.mjs', '--spend', 's.csv']]) assert.equal(project({ files: { 'p.md': '# x', 's.csv': 'a' } }).script(...s).code, 2);
});

test('a financial entity: a supplier in scope needs its arrangement, a critical one its exit strategy', () => {
  const row = description('ict-arrangements.json').example[0];
  const run = (arrangement) => project({ rows: { vendors: [{ ...MAIL, doraScope: true }, { ...HOST }], 'ict-arrangements': [arrangement] } }).check('ict-arrangements', ON);
  assert.equal(run(row).code, 0);
  assert.deepEqual(rules(run({ ...row, vendor: 'example-host' })), ['vendor-without-arrangement']);
  assert.deepEqual(rules(run({ ...row, supportsCritical: true })), ['no-exit-strategy', 'no-exit-strategy']);
});

test('a sub-processor named in a privacy document without a DPA row exits 1', () => {
  const page = '# Privacy\n\n## Sub-processors\n\n| Name | Purpose |\n|---|---|\n| [Example Mail](https://example.com) | mail |\n| Example Hosting SA | servers |\n\n## Your rights\n\n- Access, erasure\n';
  const run = (rows, text = page) => project({ rows: { vendors: rows }, files: { 'privacy.md': text } }).script('dpa-check.mjs', '--document', 'privacy.md');
  assert.equal(run([MAIL, HOST]).code, 0);
  assert.deepEqual(rules(run([MAIL])), ['not-a-vendor']);
  assert.deepEqual(rules(run([MAIL, without(HOST, 'dpa')])), ['no-dpa']);
  assert.deepEqual(rules(run([MAIL, { ...HOST, dpa: 'legal/none.pdf' }])), ['no-dpa'], 'an agreement that is not there');
  assert.deepEqual(rules(run([MAIL, { ...HOST, state: 'ended' }])), ['ended-vendor']);
  assert.deepEqual(rules(run([MAIL, HOST, { ...HOST, id: 'c', name: 'Example Chat' }])), ['not-disclosed']);
  assert.equal(run([MAIL, HOST], '# Privacy\n\nWe use Example Mail.\n').code, 2, 'no list: not measured');
  assert.equal(run([MAIL, HOST], '# Privacy\n## Sub-processors\nWe use Example Mail.\n').code, 2, 'prose is not read');
  const purposeFirst = '## Sub-processors\n| Purpose | Provider |\n|---|---|\n| mail | Example Mail |\n| servers | Example Hosting SA |\n';
  assert.equal(run([MAIL, HOST], purposeFirst).code, 0, 'the column of the names, not the first one');
  assert.equal(run([MAIL, HOST], '## Sub-responsabili\n| Finalità | Fornitore |\n|---|---|\n| posta | Example Mail |\n| server | Example Hosting SA |\n').code, 0);
  for (const s of ['We also use Example Chat Ltd for support.', 'Usiamo anche Example Chat per il supporto.', '<table><tr><td>Example Chat</td></tr></table>']) assert.equal(run([MAIL, HOST], page.replace('## Your rights', `${s}\n\n## Your rights`)).code, 2, s);
  assert.equal(run([MAIL, HOST], page.replace('| Name', 'These companies process data for us in the EU.\n\n| Name')).code, 0);
  assert.deepEqual(rules(run([MAIL, HOST, without({ ...MAIL, id: 'mail-2', name: 'Example Mail Two', alsoKnownAs: ['Example Mail'] }, 'dpa')])), ['no-dpa', 'vendor-twice']);
  assert.deepEqual(namedIn('## Sub-responsabili\n1. **Example Mail** (IE)\n- Example Hosting SA: server\n### Dettagli\n- Terzo – altro\n# Fine\n- no').names, ['Example Mail', 'Example Hosting SA', 'Terzo']);
});

const score = (files, rows = {}, config = {}) => project({ rows: { vendors: [MAIL, HOST], 'service-terms': [TERM, { ...TERM, id: 'mail-99', below: 99, creditPercent: 25 }], ...rows }, files, config })
  .script('vendor-score.mjs', ...Object.keys(files).flatMap((f) => [`--${f.replace('.csv', '')}`, f]));

test('availability below a term prints the credit and exits 1; the lowest step reached decides', () => {
  const run = (percent) => score({ 'availability.csv': `vendor,service,month,availability\nExample Mail,smtp,2026-11,${percent}\n` });
  assert.equal(run('99.9').code, 0);
  const first = run('99.89');
  assert.equal(first.code, 1);
  assert.match(first.findings[0].message, /= 20\.00 EUR$/);
  assert.match(run('98.5').findings[0].message, /= 50\.00 EUR$/);
  assert.equal(run('n/a').code, 2);
  assert.match(score({ 'availability.csv': 'vendor;service;month;availability\nExample Mail;smtp;2026-11;99,5\n' }).findings[0].message, /= 20\.00 EUR$/);
  for (const share of ['0.999', '1', '0.5']) assert.equal(run(share).code, 2, `${share}: a share or a per cent?`);
  assert.equal(run('0').code, 1, 'down for the whole month');
  const twice = score({ 'availability.csv': 'vendor,service,month,availability\nExample Mail,smtp,2026-11,99.5\nexample mail ltd,smtp,2026-11,99.5\n' });
  assert.deepEqual([twice.code, rules(twice)], [1, ['credit']], 'one month is credited once');
  assert.equal(score({ 'availability.csv': 'vendor,service,month,availability\nExample Mail,imap,2026-11,99\n' }).code, 2, 'no term recorded');
});

test('a monthly fee that can be read two ways gives no credit', () => {
  const row = (fee) => `id,vendor,service,below,creditPercent,monthlyFee,currency,clause\nt,${TERM.vendor},smtp,99.9,10,${fee},EUR,cl. 4\n`;
  const run = (fee) => project({ rows: { vendors: [MAIL] }, files: { '.emberdoor/registers/service-terms.csv': row(fee), 'a.csv': 'vendor,service,month,availability\nExample Mail,smtp,2026-11,99.5\n' } }).script('vendor-score.mjs', '--availability', 'a.csv');
  const bad = run('1.500');
  assert.deepEqual([bad.code, bad.findings], [2, []]);
  assert.match(bad.unmeasured.join(), /1\.500 can be read two ways/);
  assert.match(run('1500').findings[0].message, /= 150\.00 EUR$/);
});

test('spend: a supplier with no row exits 1; totals keep currencies apart; a shared category is listed', () => {
  const head = 'vendor,amount,currency\n';
  const good = score({ 'spend.csv': `${head}Example Mail,10.10,EUR\nexample mail ltd,0.20,EUR\nExample Hosting SA,5,USD\n` }, { vendors: [MAIL, { ...HOST, category: 'email' }] });
  assert.equal(good.code, 0);
  assert.ok(good.facts.includes('spend by vendor  Example Mail Ltd  10.30 EUR'), good.facts.join('\n'));
  assert.ok(good.facts.includes('spend by category  email  5.00 USD'));
  assert.ok(good.facts.some((f) => f.startsWith('same category  email: Example Mail Ltd, Example Hosting SA')));
  assert.deepEqual(rules(score({ 'spend.csv': `${head}Nobody Inc,1,EUR\n` })), ['vendor-not-recorded']);
  for (const bad of ['Example Mail,"1,500.00",EUR', 'Example Mail,1.005,EUR', 'Example Mail,1,euro']) assert.equal(score({ 'spend.csv': `${head}${bad}\n` }).code, 2, bad);
  assert.equal(score({ 'spend.csv': 'supplier,amount\nx,1\n' }).code, 2);
  assert.ok(score({ 'spend.csv': 'vendor;amount;currency\nExample Mail;12.000,50;EUR\n' }).facts.includes('spend by vendor  Example Mail Ltd  12000.50 EUR'));
  for (const bad of ['Example Mail,12.000,EUR', 'Example Mail,12.000 €,EUR']) assert.equal(score({ 'spend.csv': `${head}${bad}\n` }).code, 2, bad);
  assert.deepEqual(rules(score({ 'spend.csv': `${head}Example Mail,1,EUR\n` }, {}, { procurement: { categories: ['email'] } })), ['unknown-category']);
});
