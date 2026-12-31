/** The Italian and global controls read again on 24 December 2026: who is bound, from when, with which exceptions, in which text. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const load = (id) => JSON.parse(readFileSync(new URL(`../packs/${id}.json`, import.meta.url), 'utf8'));
const it = load('it');
const gbl = load('global-baseline');
const DAY = '2026-12-24';
const controls = [...it.controls, ...gbl.controls];
const reread = [...it.pack.sources, ...gbl.pack.sources].filter((s) => s.checkedOn === DAY);
const control = (id) => controls.find((c) => c.controlId === id);
const hints = (id) => control(id).evidenceHints.join('\n');
const EAA_SERVICES = /Since 28 June 2025.*to providers of services covered by Legislative Decree 82\/2022.*Art\. 25\(3\)/;

/** Per control: what decides whether something is a gap, so it must stand in `requirement`. */
const REQUIREMENT = {
  'it-garante-cookie-guidance': [/10 June 2021/, /scrolling alone is not consent/, /as immediate, usable and accessible/, /except in stated cases.*six months/],
  'it-garante-sysadmin-logs': [/still treats as a guideline/, /compatible with the GDPR/, /log-ins for at least six months/, /once a year/, /administrative and accounting purposes is outside/],
  'it-worker-monitoring': [/collective agreement or, failing that/, /Art\. 4\(2\)/, /does not cover the tools workers use to do their job/, /adequately informed.*Art\. 4\(3\)/],
  'it-garante-email-metadata': [/Non-binding/, /few days.*21 days/, /documented special conditions/, /Art\. 4\(1\) of Law 300\/1970/],
  'it-stanca-accessibility': [/EUR 500 million/, /disproportionate.*Art\. 3-ter/, /declaration.*Art\. 3-quater/, EAA_SERVICES],
  'it-agid-accessibility-guidelines': [/its own or a third party's assessment/, /23 September each year/, /public bodies do so only through AgID's platform/, EAA_SERVICES],
  'it-accessibility-feedback-channel': [/within thirty days/, /digital ombudsman/, EAA_SERVICES],
  'it-agid-software-acquisition-guidelines': [/bind administrations, not their suppliers/, /no warranty or support/, /public order and security, national defence or elections/],
  'it-agid-interoperability': [/Art\. 2\(2\)/, /should use/, /private parties/, /already active may stay in use \(Art\. 50-ter\(7\)\)/],
  'it-public-procurement-documentation': [/Art\. 91/, /Law 136\/2010 Art\. 3/, /contracting authority's task \(Art\. 115, 116\)/],
  'it-agid-cloud-qualification': [/ordinary, critical or strategic/, /private providers are qualified \(Art\. 17\)/, /public ones.*Art\. 15/, /in the EU.*documented exceptions/],
  'it-nis2-transposition': [/24 hours.*72 hours.*one month/, /1 January 2027.*31 July 2027/, /^Essential and important entities register with ACN/, /Art\. 3\(14\).*Art\. 32\(3\).*exempt from these measures and reports, not from registration/, /Art\. 3\(15\) are outside the decree/, /registration does not wait for those dates.*between 1 January and 28 February each year \(Art\. 7\(1\)\)/],
  'it-digital-preservation': [/person responsible for preservation/, /outside preservation service is optional/, /private parties \(CAD Art\. 2\(3\)\)/],
  'gbl-asvs-authn-session': [/From Level 2.*6\.3\.3.*11\.4\.2.*7\.3/],
  'gbl-asvs-access-control': [/explicit permission/, /trusted service layer, not by client-side code \(8\.3\.1\)/],
  'gbl-asvs-validation-encoding': [/allow list or an expected structure/, /parameterised or otherwise protected/],
  'gbl-asvs-secrets-config': [/At Level 1.*15\.2\.1.*From Level 2.*13\.3\.1.*13\.4\.2.*15\.1\.2/],
  'gbl-wcag22-perceivable': [/purely decorative/, /or available in text/, /exceptions/],
  'gbl-wcag22-operable': [/except where it depends on the path/, /moved away from a component/],
  'gbl-wcag22-input': [/unless it is essential/, /24 by 24 CSS pixels or meet a listed exception/, /in the same process/, /another listed option/],
  'gbl-wcag22-robust': [/^All interface components/, /values and changes/],
  'gbl-sbom-generate': [/voluntary guidance/, /producer and licence/, /unknown/, /creates no new requirement/],
  'gbl-supplychain-provenance': [/hosted build platform/, /generates and signs provenance/],
};

/** Per control: the article, chapter, criterion or document the instrument has to name. */
const INSTRUMENT = {
  'it-garante-cookie-guidance': /9677876/,
  'it-garante-sysadmin-logs': /27 November 2008.*1577499/,
  'it-worker-monitoring': /L\. 300\/1970\) Art\. 4/,
  'it-garante-email-metadata': /no\. 364 of 6 June 2024.*10026277/,
  'it-stanca-accessibility': /Art\. 3, 3-ter, 3-quater and 4/,
  'it-agid-accessibility-guidelines': /21 December 2022.*26 April 2022/,
  'it-accessibility-feedback-channel': /Art\. 3-quater.*3-quinquies/,
  'it-agid-software-acquisition-guidelines': /9 May 2019/,
  'it-agid-interoperability': /Art\. 50-ter.*v1\.2/,
  'it-public-procurement-documentation': /D\.Lgs\. 36\/2023\) Art\. \d.*L\. 136\/2010 Art\. 3/,
  'it-agid-cloud-qualification': /^ACN.*21007\/24.*Art\. 33-septies/,
  'it-nis2-transposition': /D\.Lgs\. 138\/2024.*Art\. 7, 23, 24, 25.*379907\/2025.*127434\/2026/,
  'it-digital-preservation': /May 2021/,
  'gbl-asvs-authn-session': /5\.0\.0 V6 .*V7 /,
  'gbl-asvs-access-control': /5\.0\.0 V8 Authorization/,
  'gbl-asvs-validation-encoding': /5\.0\.0 V1 .*V2 /,
  'gbl-asvs-secrets-config': /5\.0\.0 V13 .*V15 /,
  'gbl-sbom-generate': /2026 Minimum Elements/,
  'gbl-supplychain-provenance': /SLSA v1\.2.*Build L2/,
};
const WCAG = ['perceivable', 'operable', 'input', 'robust'].map((n) => `gbl-wcag22-${n}`);

test('each control says whom it binds, from when and with which exceptions', () => {
  for (const [id, wanted] of Object.entries(REQUIREMENT)) for (const w of wanted) assert.match(control(id).requirement, w, id);
});

test('each control names the article, chapter or document, and a source of that day names the control', () => {
  for (const [id, wanted] of Object.entries(INSTRUMENT)) assert.match(control(id).instrument, wanted, id);
  for (const id of Object.keys(REQUIREMENT)) assert.ok(reread.some((s) => s.note.includes(id)), id);
});

test('limits that a reader needs while collecting evidence stand in the steps', () => {
  assert.match(hints('it-nis2-transposition'), /2024\/2690/);
  assert.match(hints('it-nis2-transposition'), /identified before 16 October 2024.*Legislative Decree 65\/2018.*1% of national users or one million.*measures adopted before that date under Decree 65\/2018 or the ministerial decree of 12 December 2018.*\(determination 379907\/2025, Art\. 1, 5 and 6\)/);
  assert.doesNotMatch(control('gbl-iso27701-minimisation').instrument, /limitation|minimisation/, 'a name that reads like a clause of a text not read');
  assert.match(hints('it-agid-cloud-qualification'), /30 June 2026/);
  assert.match(hints('it-agid-interoperability'), /Art\. 50-ter\(2-bis\)/);
  assert.match(hints('it-public-procurement-documentation'), /EUR 40,000/);
  assert.match(hints('it-garante-email-metadata'), /not the content/);
  assert.match(hints('gbl-asvs-validation-encoding'), /Level 1/);
});

test('the WCAG controls say which text the ISO edition is, and the trap criterion is cited', () => {
  for (const id of WCAG) assert.match(control(id).instrument, /ISO\/IEC 40500:2025 is the October 2023 version of WCAG 2\.2/, id);
  assert.match(control('gbl-wcag22-operable').instrument, /2\.1\.2 No Keyboard Trap/);
});

test('the predicates follow the scope of the texts', () => {
  assert.deepEqual(control('it-digital-preservation').appliesWhen, { allOf: ['markets.it'] });
  assert.ok(control('it-agid-accessibility-guidelines').appliesWhen.anyOf.includes('product.web-ui'));
  const web = { anyOf: ['product.web-ui', 'product.api-only', 'product.mobile-app'] };
  for (const c of gbl.controls.filter((x) => x.controlId.startsWith('gbl-asvs-'))) assert.deepEqual(c.appliesWhen, web, c.controlId);
});

test('the flag stands on every control whose cited text was not opened, and on no other', () => {
  assert.deepEqual(controls.filter((c) => c.unverifiedCitation).map((c) => c.controlId), gbl.controls.filter((c) => /^gbl-(?:iso|soc2)/.test(c.controlId)).map((c) => c.controlId));
  for (const id of ['gbl-iso27701-role', 'gbl-iso27701-minimisation']) {
    assert.match(control(id).instrument, /ISO\/IEC 27701:2025/);
    assert.match(control(id).requirement, /^Not verified: the text is sold\. Our own check, not what a clause says: /);
  }
  assert.match(gbl.pack.sources.find((s) => s.note?.includes('gbl-iso27701-role')).note, /clauses.*were not read/);
});

test('a later date holds back only the duty that carries it', () => {
  assert.match(it.pack.verificationRequired, /A duty that a control dates later is not due before that date.*this does not change the control's other duties\./);
});

test('the packs claim a reading by software and nothing more', () => {
  for (const s of reread) assert.match(s.note, /^Read by software for /);
  for (const { pack } of [it, gbl]) {
    assert.equal(pack.lastReviewed, null);
    assert.match(pack.verificationRequired, /Not legal advice\..*None of this is legal advice\./);
  }
  assert.doesNotMatch(JSON.stringify([it, gbl]), /(reviewed|confirmed|approved|checked) by a (qualified )?(lawyer|DPO)/i);
});
