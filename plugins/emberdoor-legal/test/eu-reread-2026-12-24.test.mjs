/** The EU controls read again on 24 December 2026: who is bound, from when, with which exceptions, in which article (#357). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { pack, controls } = JSON.parse(readFileSync(new URL('../packs/eu.json', import.meta.url), 'utf8'));
const text = (id) => controls.find((c) => c.controlId === id).requirement;
const DAY = '2026-12-24';
const reread = pack.sources.filter((s) => s.checkedOn === DAY);
const HIGH_RISK = ['risk-management', 'data-governance', 'technical-documentation', 'human-oversight'].map((n) => `eu-aiact-${n}`);
const NOT_YET = /until that day (it is|they are) not applicable yet, and .*(nothing missing is a gap|not a gap)/;

/** Per control: whom it binds, the start date, and the conditions or exceptions it must not drop. */
const CONDITIONS = {
  'eu-aiact-prohibited': [/whoever places the system on the market/, /Since 2 February 2025/, /Since 2 December 2026/],
  'eu-aiact-classification': [/provider, deployer, importer or distributor/, /third-party conformity assessment \(Art\. 6\(1\)\), both conditions together/, /Art\. 6\(3\).*profiles people/, /Section B.*Art\. 2\(2\)/, /Art\. 111\(2\)/, /Art\. 2\(12\)/],
  'eu-aiact-transparency-users': [/Providers:.*Deployers:/, /since 2 August 2026/, /only assists standard editing/, /editorial responsibility/, /criminal offences/, /2 December 2026 \(Art\. 111\(4\)\)/],
  'eu-aiact-gpai': [/since 2 August 2025/, /free and open-source licence.*unless it has systemic risk.*Art\. 53\(2\)/, /2 August 2027/],
  'eu-aiact-literacy': [/Providers and deployers/, /technical knowledge, experience, education and training/, /since 2 February 2025/],
  'eu-nis2-risk-measures': [/medium-sized or larger.*Art\. 2/, /18 October 2024/, /can be held liable.*Art\. 20/, /2024\/2690/],
  'eu-nis2-incident-reporting': [/24 hours of becoming aware;.*72 hours of becoming aware/, /one month after the incident notification was submitted/, /still ongoing.*progress report/, /trust service provider/, /2024\/2690/, /18 October 2024/],
  'eu-dora-ict-risk': [/Art\. 16\(1\).*simplified framework/, /since 17 January 2025/],
  'eu-dora-third-party': [/Every such contract states the elements of Art\. 30\(2\)/, /Only contracts for services that support critical or important functions.*Art\. 30\(3\).*audit, and exit strategies/, /since 17 January 2025/],
  'eu-dora-resilience-testing': [/Microenterprises need no such programme but still perform the tests.*Art\. 25\(3\)/, /three years.*reduce or increase/, /since 17 January 2025/],
  'eu-cra-essential-requirements': [/^Manufacturers/, /from 11 December 2027/, NOT_YET, /substantially modified.*Art\. 69\(2\)/, /commercial activity/],
  'eu-cra-vulnerability-handling': [/duties of manufacturers/, /since 11 September 2026.*Art\. 69\(3\)/, /without undue delay and within 24 hours, and a notification without undue delay and within 72 hours, both counted from becoming aware/, /Art\. 2\(2\) to \(4\), \(6\) and \(7\)/, /14 days after a corrective or mitigating measure/, /one month of submitting the incident notification/, /from 11 December 2027/, NOT_YET, /substantially modified.*Art\. 69\(2\)/],
  'eu-eaa-accessibility': [/provided to consumers/, /after 28 June 2025/, /microenterprises that provide services are exempt \(Art\. 4\(5\)\)/, /disproportionate burden.*Art\. 14/, /Art\. 32/],
  'eu-wad-public-sector': [/Public sector bodies/, /23 September 2019.*23 September 2020.*23 June 2021/, /Member State's to provide, not the body's \(Art\. 9\(1\)\)/, /Art\. 1\(3\)/],
};

test('each control says whom it binds, from when and with which exceptions', () => {
  for (const [id, conditions] of Object.entries(CONDITIONS)) for (const c of conditions) assert.match(text(id), c, id);
});

test('the high-risk duties carry both dates, their exceptions, and are never a gap before their day', () => {
  for (const id of HIGH_RISK) {
    for (const c of [/Providers/, /2 December 2027.*Annex III.*2 August 2028.*Annex I/, NOT_YET, /Section B \(Art\. 2\(2\)\)/, /Art\. 6\(3\)/, /2 August 2030 \(Art\. 111\(2\)\)/]) assert.match(text(id), c, id);
  }
  assert.match(text('eu-aiact-classification'), NOT_YET);
});

test('each of them cites an article, and a source of that day names the control at its CELEX address', () => {
  for (const id of [...HIGH_RISK, ...Object.keys(CONDITIONS)]) {
    assert.match(controls.find((c) => c.controlId === id).instrument, /Art\. \d/, id);
    const source = reread.find((s) => s.note.includes(id));
    assert.match(source?.url ?? '', /^https:\/\/publications\.europa\.eu\/resource\/celex\/\d{5}[A-Z]\d{4}/, id);
  }
});

test('EN 301 549 is voluntary, and its presumption is tied to the directive and the version cited', () => {
  const c = controls.find((x) => x.controlId === 'eu-en301549-conformance');
  assert.doesNotMatch(c.instrument, /harmonised/);
  assert.match(c.requirement, /voluntary.*not using it is not by itself a gap.*Web Accessibility Directive.*presum.*V3\.2\.1/);
});

test('the flag stays only on the control whose cited text was not opened', () => {
  assert.deepEqual(controls.filter((c) => c.unverifiedCitation).map((c) => c.controlId), ['eu-en301549-conformance']);
  assert.match(reread.find((s) => /02018D2048/.test(s.url)).note, /clauses of the standard were not read/);
});

test('the pack claims a reading by software and nothing more', () => {
  assert.equal(pack.lastReviewed, null);
  for (const s of reread) assert.match(s.note, /^Read by software for /);
  assert.match(pack.verificationRequired, /Not legal advice\..*None of this is legal advice\./);
  assert.doesNotMatch(JSON.stringify([pack, controls]), /(reviewed|confirmed|approved|checked) by a (qualified )?(lawyer|DPO)/i);
});

test('the note on Regulation (EU) 2025/327 says that it changes the cited Art. 13', () => {
  assert.match(reread.find((s) => /32024R2847$/.test(s.url)).note, /2025\/327.*replaces Art\. 13\(4\).*Art\. 31\(3\).*adds Art\. 32\(5a\)/);
});
