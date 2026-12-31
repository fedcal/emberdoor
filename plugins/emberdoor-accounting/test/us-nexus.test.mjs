/** The US skeleton: facts per state with their source, and no state covered (M22). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { month, PLUGIN } from './helpers.mjs';

const REPO = path.join(PLUGIN, '..', '..');
const pack = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'packs', 'us-tax.json'), 'utf8'));
const US = ['--jurisdiction', 'us', '--on', '2027-01-20'];
const SOURCE = { title: 'Example Code, section 1', url: 'https://example.org/code/1', checkedOn: '2027-01-02', expires: '2027-12-31' };
const ROW = { id: 'xx', state: 'XX', physicalPresence: 'no', ruleInItsWords: 'An invented rule', ourSales: 'USD 0 in 2026', countedFrom: 'Report of 2027-01-02', source: SOURCE, decision: 'open' };
function facts(...rows) {
  const m = month('uk-chain');
  m.put('sales-tax-nexus', rows);
  return m.run('check-nexus-facts.mjs', ...US);
}
const without = (o, key) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

test('a state with its statute, the day it was read and our figure: 0, and still no state is covered', () => {
  const r = facts(ROW);
  assert.equal(r.exit, 0, r.said);
  assert.match(r.said, /No state is covered/);
  assert.match(r.said, /1 state waits for the decision of a professional: XX/);
});

test('a state with no source is rejected, and one whose source has no checkedOn too: 1', () => {
  for (const row of [without(ROW, 'source'), { ...ROW, source: without(SOURCE, 'checkedOn') }]) {
    const r = facts(row);
    assert.equal(r.exit, 1, r.said);
    assert.ok(r.report.findings.length);
  }
  assert.ok(facts({ ...ROW, source: without(SOURCE, 'checkedOn') }).rules.includes('source-undated'));
});

test('a source to read again is needed, and one past its day is a finding', () => {
  assert.deepEqual(facts({ ...ROW, source: without(SOURCE, 'expires') }).rules, ['no-day-to-read-again']);
  assert.ok(facts({ ...ROW, source: { ...SOURCE, expires: '2027-01-10' } }).rules.includes('source-expired'));
});

test('a decision needs the professional who took it', () => {
  assert.ok(facts({ ...ROW, decision: 'no-duty-now' }).rules.includes('decided-by-nobody'));
  assert.equal(facts({ ...ROW, decision: 'collect', decidedBy: 'A. Example', decidedOn: '2027-01-15' }).exit, 0);
});

test('a fact nobody knows is undetermined, with the question: 2', () => {
  const r = facts({ ...ROW, physicalPresence: 'unknown' });
  assert.equal(r.exit, 2);
  assert.match(r.said, /undetermined\. Do you have people/);
});

test('no register, or a jurisdiction with another tax: 2', () => {
  assert.equal(month('uk-chain').run('check-nexus-facts.mjs', ...US).exit, 2);
  const m = month('uk-chain');
  m.put('sales-tax-nexus', [ROW]);
  assert.equal(m.run('check-nexus-facts.mjs', '--jurisdiction', 'uk', '--on', '2027-01-20').exit, 2);
});

test('the pack holds the skeleton and no state', () => {
  assert.equal(pack.data.taxSystem, 'sales-and-use');
  assert.deepEqual(pack.subdivisions, []);
  assert.deepEqual(pack.data.nexus.statesCovered, []);
  assert.match(pack.pack.verificationRequired, /No state is covered/);
  assert.match(pack.pack.verificationRequired, /Not yet researched: ASC 606/);
  assert.match(pack.data.recordRetention.ref, /^https:\/\/www\.irs\.gov\//);
});

test('that there is no federal VAT is said to be our inference, with confidence medium', () => {
  assert.equal(pack.data.federal.confidence, 'medium');
  assert.match(pack.data.federal.statement, /our inference/);
  assert.doesNotMatch(pack.controls.find((c) => c.controlId === 'us-tax-record-retention').requirement, /state/i, 'the page of the IRS does not say what a state asks for');
});

test('the research brief lists the sources of each tier with the day they were read', { skip: !fs.existsSync(path.join(REPO, 'site')) && 'an installed copy' }, () => {
  const brief = fs.readFileSync(path.join(REPO, 'docs', 'research', 'us-sales-tax-nexus.md'), 'utf8');
  for (const tier of ['Tier 1', 'Tier 2', 'Not opened']) assert.match(brief, new RegExp(`^### ${tier}`, 'm'));
  for (const s of pack.pack.sources) assert.ok(brief.includes(s.url), s.url);
  assert.match(brief, /read on 2026-12-31/);
});

test('the pages say in both languages that no state is covered', { skip: !fs.existsSync(path.join(REPO, 'site')) && 'an installed copy' }, () => {
  const page = (lang) => fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', lang, 'how-to', 'prepare-invoices-and-tax-facts.md'), 'utf8');
  assert.match(page('en'), /\*\*No US state is covered\.\*\*/);
  assert.match(page('it'), /\*\*Nessuno stato degli Stati Uniti è coperto\.\*\*/);
});
