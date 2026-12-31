/** The catalogue of standards (M71): each value has a source and a day, laws stay in the legal packs, and no text is copied. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CATALOGUE, controlLinks, packsIn, wrongIn } from '../lib/standards-catalogue.mjs';
import { notOurs, PACK_PLUGINS } from '../lib/own-words.mjs';
import { overQuoted, quotationsIn } from '../lib/quotation.mjs';
import { folder, json, PLUGIN, read } from './search.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const catalogue = read(CATALOGUE);
const { packs } = packsIn(path.join(PLUGIN, 'packs'));
const legal = controlLinks(packsIn(path.join(REPO, 'plugins', 'emberdoor-legal', 'packs')).packs);
const run = (name, args) => spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', name), ...args], { encoding: 'utf8', timeout: 60_000 });
const copy = () => structuredClone(catalogue);
/** The catalogue with one row changed, and what is then wrong. */
const wrongAfter = (id, change) => { const c = copy(); change(c.rows.find((r) => r.id === id), c); return wrongIn(c, { packs, legal }); };
const says = (wrong, pattern) => assert.ok(wrong.some((w) => pattern.test(w)), JSON.stringify(wrong));

test('the shipped catalogue has nothing wrong, and a row for each of the 25 domains', () => {
  assert.deepEqual(wrongIn(catalogue, { packs, legal }), []);
  assert.equal(catalogue.domains.length, 25);
  assert.equal(new Set(catalogue.rows.flatMap((r) => r.domains)).size, 25);
  for (const d of catalogue.domains) assert.ok(catalogue.rows.some((r) => r.domains.includes(d) && r.edition.value !== 'unknown' && r.edition.source && r.edition.checkedOn), `${d}: a row whose edition was read`);
});

test('an edition needs a source and a day; an unknown needs where somebody looked and a question', () => {
  says(wrongAfter('iso-9001', (r) => { delete r.edition.source; }), /iso-9001: edition: has no source/);
  says(wrongAfter('iso-9001', (r) => { delete r.edition.checkedOn; }), /edition: needs the day/);
  says(wrongAfter('iso-9001', (r) => { r.edition.source = 'nowhere'; }), /"nowhere" is not described/);
  says(wrongAfter('ptes', (r) => { delete r.edition.searched; }), /does not say where somebody looked/);
  says(wrongAfter('ptes', (r) => { delete r.edition.question; }), /leaves no question/);
});

test('class and certifiable come from their lists', () => {
  says(wrongAfter('iso-9001', (r) => { r.class.value = 'norm'; }), /class: "norm" is not one of/);
  says(wrongAfter('iso-9001', (r) => { r.certifiable.value = 'yes'; }), /certifiable: "yes" is not one of/);
  says(wrongAfter('iso-9001', (r) => { delete r.certifiable.confidence; }), /needs a confidence/);
});

test('a law links to the legal packs and holds no pack here', () => {
  says(wrongAfter('eu-gdpr', (r) => { r.pack = 'shipped:std-iso27701'; }), /a law stays in the legal packs/);
  says(wrongAfter('eu-gdpr', (r) => { r.legalLinks.push('eu#eu-gdpr-999'); }), /which no legal pack holds/);
  says(wrongAfter('eu-gdpr', (r) => { delete r.legalLinks; }), /no "legalLinks"/);
});

test('a pack agrees with its row: the edition, and guidance stays guidance', () => {
  says(wrongAfter('iso-27001', (r) => { r.edition.value = '2013'; }), /says edition 2013, and the pack std-iso27001 was written for 2022/);
  says(wrongAfter('iso-27001', (r) => { r.class.value = 'guidance'; }), /is guidance, and the pack holds std-iso27001-2022-c4-scope as a requirement/);
  says(wrongAfter('iso-27001', (r) => { r.pack = 'shipped:std-none'; }), /does not ship/);
  const named = new Set(catalogue.rows.map((r) => r.pack).filter((p) => p.startsWith('shipped:')).map((p) => p.slice(8)));
  assert.deepEqual([...packs.keys()].filter((id) => !named.has(id)), [], 'each pack of the plugin has a row');
});

test('the two lists of the plugin give one edition for one document', () => {
  const current = read(path.join(PLUGIN, 'data', 'standards.json')).rows.filter((r) => r.status !== 'withdrawn');
  const plain = (e) => e.replace(/^v(?=\d)/i, '');
  const apart = catalogue.rows.filter((r) => r.edition.value !== 'unknown').flatMap((r) => {
    const same = current.filter((s) => s.designation === r.number || s.designation === `${r.publisher} ${r.number.split(' ').at(-1)}`);
    return same.length && !same.some((s) => plain(s.edition) === plain(r.edition.value)) ? [`${r.id}: ${r.edition.value}, not ${same.map((s) => s.edition)}`] : [];
  });
  assert.deepEqual(apart, []);
});

test('nobody is said to certify without a page that says so', () => {
  for (const r of catalogue.rows.filter((x) => x.certifiable.value === 'certification')) {
    assert.equal(r.class.value, 'mss', r.id);
    assert.ok(['iaf-mla', 'ukas-cb', 'iso-open-data'].includes(r.certifiable.source), r.id);
    if (r.certifiable.source === 'iso-open-data') assert.equal(r.certifiable.confidence, 'medium', `${r.id}: seen only through the standard for its certification bodies`);
  }
  // The terms of ISO allow its Open Data and not its site (docs/adr/XXXX-limit-the-text-of-standards.md).
  assert.deepEqual(Object.values(catalogue.sources).filter((s) => /(^|\.)iso\.org\//.test(new URL(s.url).host + '/')), []);
  assert.equal(catalogue.rows.find((r) => r.id === 'aicpa-soc2').certifiable.value, 'attestation');
  assert.equal(catalogue.rows.find((r) => r.id === 'iso-27002').certifiable.value, 'none');
});

test('eleven management systems share the elements of the integrated system', () => {
  const shared = catalogue.rows.filter((r) => r.sharedElements);
  assert.deepEqual(shared.map((r) => r.id).sort(), ['iso-14001', 'iso-20000-1', 'iso-22301', 'iso-27001', 'iso-27701', 'iso-37001', 'iso-37301', 'iso-42001', 'iso-45001', 'iso-50001', 'iso-9001']);
  assert.ok(shared.every((r) => r.class.value === 'mss'));
});

test('the sector schemes are rows without checks, each researched or with its question', () => {
  const sector = catalogue.rows.filter((r) => r.sector);
  assert.deepEqual(sector.map((r) => r.id).sort(), ['iec-62304', 'iec-82304-1', 'iso-13485', 'iso-14971', 'us-cmmc', 'us-qmsr', 'eu-mdr'].sort());
  assert.ok(sector.every((r) => r.pack === 'none' && r.packReason));
  const c = copy(); delete c.rows.find((r) => r.id === 'us-cmmc').certifiable.searched;
  const file = path.join(folder({ 'c.json': JSON.stringify(c) }, { git: false }), 'c.json');
  assert.equal(run('catalogue-lint.mjs', [file]).status, 1);
});

/* ------------------------------------------------------------ the lint, as a person starts it */

const LONG = Array.from({ length: 26 }, (_, i) => `word${i}`).join(' ');
const FROM = '(NIST CSF v2.0, GV.OC-01)';
const lintWith = (change) => {
  const c = copy(); change(c.rows, c);
  return run('catalogue-lint.mjs', [path.join(folder({ 'c.json': JSON.stringify(c) }, { git: false }), 'c.json'), '--json']);
};
const finds = (r, pattern) => { assert.equal(r.status, 1, r.stdout + r.stderr); says(json(r).findings, pattern); };

test('the lint: 0 on what is shipped', () => {
  const r = run('catalogue-lint.mjs', ['--json']);
  assert.deepEqual(json(r).findings, []);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('every source that is ISO Open Data names its licence with the address, and the notice travels with the plugin', () => {
  const link = 'https://opendatacommons.org/licenses/by/1-0/';
  const sources = (file) => [...JSON.stringify(read(path.join(PLUGIN, 'data', file))).matchAll(/"[^"]*ISO Open Data[^"]*"/g)].map((m) => m[0]);
  for (const s of sources('standards.json')) assert.ok(s.includes(link), s);
  assert.equal(catalogue.sources['iso-open-data'].licence.includes(link) || catalogue.sources['iso-open-data'].title.includes(link), true);
  const notices = [path.join(PLUGIN, 'NOTICE'), path.join(REPO, 'NOTICE'), path.join(PLUGIN, 'README.md'), ...['en', 'it'].flatMap((l) => ['reference/standards-catalogue.md', 'plugins/standards.md'].map((f) => path.join(REPO, 'site/src/content/docs', l, f)))];
  for (const f of notices) assert.ok(fs.readFileSync(f, 'utf8').includes(link), f);
  for (const f of notices) assert.match(fs.readFileSync(f, 'utf8'), /(?:not\s+covered\s+by|non\s+sono\s+coperte\s+dalla)\s+(?:the\s+)?Apache License 2\.0/, f);
  for (const f of notices.slice(0, 2)) assert.match(fs.readFileSync(f, 'utf8'), /Contains information from ISO Open Data[\s\S]*not covered by\s+the Apache License 2\.0/, f);
  for (const s of read(path.join(PLUGIN, 'packs', 'std-secdev.json')).pack.sources.filter((x) => /OWASP/.test(x.instrument))) assert.match(s.instrument, /CC BY-SA 4\.0/);
});

test('the lint: 1 when a quotation is too long, repeated, too frequent or without a source', () => {
  finds(lintWith((rows) => { rows[0].note = `"${LONG}" ${FROM}`; }), /a quotation of 26 words/);
  finds(lintWith((rows) => { rows[0].note = `"one two three four" ${FROM} and “five six seven eight” ${FROM}`; }), /2 quotations, and the limit is 1/);
  finds(lintWith((rows) => { rows[0].note = '"one two three four" as the standard says'; }), /does not say where it comes from/);
  finds(lintWith((rows) => { for (let i = 0; i < 11; i += 1) rows[i].note = `"one two three four" ${FROM}`; }), /11 quotations from nist csf/);
});

test('the lint: 1 for any words of a publisher whose licence does not allow it, however few and in any quotation marks', () => {
  for (const from of ['(ISO 9001:2026, 4.1)', '(IEC 62443:2018, 4.1)', '(CIS Controls v8.1, 7.1)', '(PCI DSS v4.0.1, 6.3.2)', '(AICPA TSC:2022, CC7.1)', '(BS EN 31010:2019, 5.2)', '(UNI CEI EN 27001:2023, 4.1)', '(COBIT:2019, APO01)']) {
    for (const words of ['"one two three four"', '"one two"', "'one two three four'", '‘one’', '«one two»']) finds(lintWith((rows) => { rows[0].note = `${words} ${from}`; }), /only of NIST, W3C, OWASP, SLSA and EU law may be repeated/);
  }
  finds(lintWith((rows) => { rows[0].note = '"scope" (UNI CEI EN 27001)'; }), /may be repeated/);
  for (const from of ['(NIST SP 800-218 v1.1, PW.8.2)', '(W3C WCAG v2.2, 1.1.1)', '(OWASP SAMM v2.2, G-SM)', '(SLSA v1.2, Build L3)', '(Regulation EU 2016/679:2016, Art. 5)']) assert.equal(lintWith((rows) => { rows[0].note = `"one two three four" ${from}`; }).status, 0, from);
  assert.equal(lintWith((rows) => { rows[0].note = `The team's "scope" is a name, and it isn't a quotation`; }).status, 0);
});

test('only NIST, W3C, OWASP, SLSA and EU law may be quoted, and no shipped file quotes anybody else (the maintainer, 2026-12-31)', () => {
  const quoting = (from) => overQuoted([{ name: 'x', value: `"one two three four" ${from}` }]);
  for (const from of ['(NIST CSF v2.0, GV.OC-01)', '(W3C WCAG v2.2, 1.1.1)', '(WCAG v2.2, 1.1.1)', '(OWASP ASVS v5.0.0, 13.3.1)', '(SLSA v1.2, Build L3)', '(Regulation EU 2016/679:2016, Art. 5)', '(Directive EU 2022/2555:2022, Art. 21)']) assert.deepEqual(quoting(from), [], from);
  const others = [...new Set(catalogue.rows.filter((r) => !/^(?:NIST|W3C|OWASP|SLSA|OpenSSF|European Union|EU)\b/.test(r.publisher) && r.class.value !== 'law').map((r) => r.publisher))];
  assert.ok(others.length > 10, others.join());
  for (const p of [...others.map((x) => x.replace(/[():]/g, ' ')), 'Regulation of a club', 'Nistor', 'ETSI', 'COSO']) assert.equal(quoting(`(${p} 1:2026, 4.1)`).length, 1, p);
  const data = [CATALOGUE, path.join(PLUGIN, 'data', 'flows.json'), path.join(PLUGIN, 'data', 'standards.json')].map(read);
  const all = [...data, ...PACK_PLUGINS.map((n) => packsIn(path.join(REPO, 'plugins', n, 'packs')).packs).filter(Boolean).flatMap((m) => [...m.values()])];
  assert.ok(all.length > 30);
  const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
  assert.deepEqual(all.flatMap(strings).flatMap((value) => overQuoted([{ name: value.slice(0, 80), value }])).filter((w) => /may be repeated/.test(w)), []);
});

test('the lint: a control of a sold standard says that the check is ours, in every pack of every plugin', () => {
  const control = { controlId: 'x-1', instrument: 'ISO/IEC 27001:2022 A.5.1', requirement: 'A policy is written and approved.' };
  const pack = (more) => new Map([['x', { pack: { id: 'x' }, controls: [{ ...control, ...more }] }]]);
  says(notOurs(pack({})), /x, x-1: .*"unverifiedCitation".*in our own words/);
  for (const instrument of ['EN ISO 9001:2026', 'UNI EN ISO 9001:2026', 'BS EN ISO 9001:2026', 'Annex A of ISO/IEC 27001', 'UNI 11337', 'PCI DSS v4.0.1 6.3', 'SOC 2 CC7.1', 'CIS Controls v8.1 7', 'IEC 62443-4-1']) assert.equal(notOurs(pack({ instrument })).length, 1, instrument);
  for (const more of [{ unverifiedCitation: true }, { requirement: 'Not verified: the text is sold. Our own check, not what a clause says: a policy exists.' }, { requirement: 'In our words: a policy exists.' }, { instrument: 'NIST CSF 2.0 GV.PO-01' }, { instrument: 'CISA and partners' }, { instrument: 'WCAG 2.2 (ISO/IEC 40500)' }, { instrument: 'EN 301 549' }]) assert.deepEqual(notOurs(pack(more)), [], JSON.stringify(more));
  const folders = fs.readdirSync(path.join(REPO, 'plugins')).filter((n) => packsIn(path.join(REPO, 'plugins', n, 'packs')).packs);
  assert.deepEqual(folders.filter((n) => !PACK_PLUGINS.includes(n)), [], 'the lint knows every plugin with packs');
});

test('the lint: ten quotations of 25 words with their source are within the limit', () => {
  const words = LONG.split(' ').slice(1).join(' ');
  const r = lintWith((rows) => { for (let i = 0; i < 10; i += 1) rows[i].note = `«${words}» (OWASP ASVS v5.0.0, 13.3.1)`; });
  assert.equal(r.status, 0, r.stdout);
  assert.equal(quotationsIn(`"the scope" is a name`).length, 0);
  assert.equal(quotationsIn('"one two three four" (OWASP ASVS v5.0.0, 13.3.1)')[0].standard, 'owasp asvs');
});

test('the lint: 2 when the file is missing, is not JSON or is no catalogue', () => {
  const root = folder({ 'bad.json': '{', 'other.json': '{"rows":[]}' }, { git: false });
  for (const f of ['bad.json', 'other.json', 'absent.json']) assert.equal(run('catalogue-lint.mjs', [path.join(root, f)]).status, 2, f);
  assert.equal(run('catalogue-lint.mjs', ['--on', 'soon']).status, 2);
});

test('the lint: a row past its day is found', () => {
  assert.doesNotMatch(run('catalogue-lint.mjs', ['--on', '2027-03-31']).stdout, /had to be read again/);
  assert.match(run('catalogue-lint.mjs', ['--on', '2027-04-01']).stdout, /had to be read again by 2027-03-31/);
});

/* ------------------------------------------------------------ the list */

test('the list prints a standard without a pack as "catalogued, no checks"', () => {
  const r = run('standards-list.mjs', ['--domain', 'data']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /iso-8000-1 .*catalogued, no checks/);
  assert.match(r.stdout, /iso-25012 .*pack std-iso25012/);
  assert.match(r.stdout, /eu-data-act .*law, no legal pack covers it yet/);
  assert.doesNotMatch(r.stdout, /iso-9001 /);
  assert.equal(run('standards-list.mjs', ['--domain', 'nothing']).status, 2);
});

test('the list of what a project adopted follows its profile, and unknown is not a yes', () => {
  const profile = (facts) => ({ '.emberdoor/compliance/profile.json': JSON.stringify({ facts }) });
  const root = folder(profile({ 'adopts.iso9001': true, 'adopts.iso27001': 'unknown', 'adopts.iso14001': false }), { git: false });
  const r = run('standards-list.mjs', ['--adopted', '--root', root, '--json']);
  assert.deepEqual(json(r).map((x) => x.id), ['iso-9001']);
  assert.equal(run('standards-list.mjs', ['--adopted', '--root', folder({}, { git: false })]).status, 2);
});

test('the page of the site shows each row with the edition of the catalogue, in both languages', () => {
  for (const [lang, unknown] of [['en', 'not known'], ['it', 'non nota']]) {
    const page = fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', lang, 'reference', 'standards-catalogue.md'), 'utf8');
    const absent = catalogue.rows.filter((r) => !page.includes(`| \`${r.id}\` | ${r.number} | ${r.edition.value === 'unknown' ? unknown : r.edition.value} |`));
    assert.deepEqual(absent.map((r) => r.id), [], `${lang}: these rows are absent or old`);
  }
});
