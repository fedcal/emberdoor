/** The controls of the other countries read again on 24 December 2026: who is bound, from when, with which exceptions, in which text. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const load = (id) => JSON.parse(readFileSync(new URL(`../packs/${id}.json`, import.meta.url), 'utf8'));
const na = load('north-america');
const uk = load('uk-apac-latam');
const DAY = '2026-12-24';
const controls = [...na.controls, ...uk.controls];
const reread = [...na.pack.sources, ...uk.pack.sources].filter((s) => s.checkedOn === DAY);
const control = (id) => controls.find((c) => c.controlId === id);
const hints = (id) => control(id).evidenceHints.join('\n');
const INDIA = /^Applies from 13 May 2027, the government's own reading of the eighteen-month term.*before that day nothing missing is a gap/;

/** Per control: what decides whether something is a gap, so it must stand in `requirement`. */
const REQUIREMENT = {
  'na-state-ai-discrimination': [/from 1 January 2027/, /within 30 days/, /commercially reasonable/, /2024 text.*started on 30 June 2026.*is replaced from that date/, /whether it was being enforced on 24 December 2026 was not established/, /Before 1 January 2027 nothing missing under the new text is a gap/],
  'na-sox-records-retention': [/^Auditors of issuers keep.*seven years/, /anyone, the issuer included/, /set no general retention period for the issuer's own records/],
  'na-marketing-communications': [/unless the recipient agreed beforehand/, /10 business days/, /autodialer or an artificial or prerecorded voice/, /do-not-call/],
  'na-biometric-statutes': [/^State law differs/, /Illinois.*private right of action/, /Texas requires notice and consent/, /Washington accepts notice, consent or a mechanism/],
  'na-state-health-data': [/^In Washington/, /or be necessary for a product or service the consumer requested/, /signed authorization/, /geofences/],
  'na-glba-safeguards': [/under FTC jurisdiction/, /as soon as possible, and within 30 days of discovery.*unencrypted information of at least 500 consumers/, /fewer than 5,000 consumers are exempt/],
  'na-state-privacy-patchwork': [/^Each within its own scope and thresholds/, /but not Utah/, /under listed conditions, Texas \(§ 541\.055\(e\)\)/],
  'na-state-breach-notification': [/access to or acquisition of/, /depending on the state/, /no-harm exceptions/],
  'na-section-508': [/^Federal agencies/, /WCAG 2\.0 Level A and AA/, /undue burden/, /does not bind state and local bodies/],
  'na-ada-title-iii-web': [/WCAG 2\.1 Level AA/, /26 April 2027/, /26 April 2028/, /not a gap under that rule/, /Title III has no wording on websites/],
  'na-nyc-ll144-aedt': [/employment agencies/, /substantially assists or replaces/, /from the past year/, /at least 10 business days/],
  'ca-accessibility': [/except the smallest private ones/, /phase in from 5 December 2027, and until the date that applies to the entity their absence is not a gap/, /50 or more employees.*WCAG 2\.0 Level AA/],
  'uk-gdpr-reform': [/since 5 February 2026/, /Since 19 June 2026.*within 30 days.*s\. 164A/, /Art\. 30\) did not change/],
  'uk-pecr-cookies': [/unless a Schedule A1 exception applies/, /soft opt-in/, /telephone marketing has its own rules/],
  'uk-international-transfers': [/regulations approving it/, /not materially lower/, /EU clauses alone do not cover a UK transfer/],
  'br-lgpd-rights-and-dpo': [/controller appoints an encarregado and publishes the encarregado's identity and contact details/, /small agents may offer a contact channel/],
  'br-lgpd-security-and-incidents': [/communicated by the controller/],
  'in-dpdp-notice-consent': [INDIA, /Eighth Schedule/],
  'in-dpdp-fiduciary-duties': [INDIA, /unless a law requires retention/, /notified as Significant Data Fiduciaries/, /data protection impact assessments and data audits/],
  'in-dpdp-children': [INDIA, /are prohibited, except/],
  'in-dpdp-breach': [INDIA, /any personal data breach/, /72 hours/],
  'jp-appi-purpose-and-consent': [/with listed exceptions/, /endeavours to keep/],
  'jp-appi-third-party-and-transfers': [/unless a listed exception applies, the country is designated as equivalent, or the recipient/, /with listed exceptions/],
  'jp-appi-incident-report': [/Commission's rules designate/],
  'au-privacy-cross-border': [/APP entity/, /Exceptions include/],
  'au-notifiable-breaches': [/within 30 days/, /remedial action/],
  'au-privacy-reform-automated-decisions': [/^Since 10 December 2026/, /could reasonably be expected to significantly affect/],
  'au-disability-discrimination-web': [/unjustifiable hardship/, /names no technical standard/],
  'cn-pipl-consent-and-basis': [/of which consent is one/, /separate consent/],
  'cn-pipl-cross-border': [/^Unless an exemption applies/, /low volumes of non-sensitive data/],
  'cn-pipl-impact-assessment': [/beforehand/, /at least three years/],
  'cn-data-security-classification': [/graded under a state system/, /critical information infrastructure operators/],
};
/** Read again and found right: the sentence stands, additions are in the steps. */
const CONFIRMED = ['na-hipaa-breach-notification', 'ca-quebec-law25', 'br-lgpd-transfers'];

/** A text that the control cites was not opened: the flag stays, and a step names that text. */
const NOT_OPENED = {
  'na-state-privacy-patchwork': /Oregon.*not opened/,
  'na-state-health-data': /Nevada.*not opened/,
  'na-biometric-statutes': /Illinois statute.*not opened/,
  'na-state-breach-notification': /Florida, New York and Texas.*not opened/,
  'na-nyc-ll144-aedt': /codified text.*not opened/,
  'ca-quebec-law25': /consolidated Act.*not opened/,
  'ca-accessibility': /consolidated federal text.*not opened/,
  'uk-international-transfers': /ICO.*not opened/,
  'br-lgpd-security-and-incidents': /15\/2024.*not opened/,
  'au-disability-discrimination-web': /WCAG level.*not opened/,
  'cn-data-security-classification': /Cybersecurity Law.*not opened/,
  'na-ada-title-iii-web': /court decisions were not opened/,
  'jp-appi-third-party-and-transfers': /equivalent countries, which was not opened/,
  'cn-pipl-consent-and-basis': /consolidated text was not opened/,
  'cn-pipl-cross-border': /consolidated text was not opened/,
  'cn-pipl-impact-assessment': /consolidated text was not opened/,
};

test('each control says whom it binds, from when and with which exceptions', () => {
  for (const [id, wanted] of Object.entries(REQUIREMENT)) for (const w of wanted) assert.match(control(id).requirement, w, id);
  assert.doesNotMatch(control('uk-gdpr-reform').requirement, /affecting.*records of processing/);
});

test('each control reread is named by a source of that day', () => {
  for (const id of [...Object.keys(REQUIREMENT), ...CONFIRMED]) assert.ok(reread.some((s) => s.note.includes(id)), id);
});

test('the flag stays where a cited text was not opened, and a step names that text', () => {
  assert.deepEqual(controls.filter((c) => c.unverifiedCitation).map((c) => c.controlId).sort(), Object.keys(NOT_OPENED).sort());
  for (const [id, text] of Object.entries(NOT_OPENED)) assert.match(hints(id), text, id);
});

test('the predicates follow the party the text binds', () => {
  const { appliesWhen } = control('na-section-508');
  assert.deepEqual(appliesWhen, { allOf: ['markets.us'], anyOf: ['org.sells-to-us-federal', 'org.public-body'] });
  assert.match(hints('na-section-508'), /^ask: is the public body a federal agency of the United States.*state, local or foreign body/);
});

test('limits that a reader needs while collecting evidence stand in the steps', () => {
  assert.match(hints('na-state-privacy-patchwork'), /Connecticut.*since 1 July 2026.*sensitive data of consumers \(residents of the state, except people whose dealings.*only in a job or business role\).*only to complete a payment.*for sale in trade or commerce.*§ 42-517/);
  assert.match(hints('ca-accessibility'), /5 December 2027.*averaging 100 or more employees, for training the employees who develop, maintain or procure ICT; 5 December 2028.*public mobile apps launched and public documents made available from then on.*averaging 500 or more.*accessibility statement of those private entities, if they have a duty under these rules; band councils and some bodies acting for them are exempt until 31 December 2033; broadcasting, telecommunications and transport providers are outside/);
  assert.match(hints('jp-appi-third-party-and-transfers'), /for a recipient abroad.*Art\. 28\(1\)/);
  for (const id of ['in-dpdp-fiduciary-duties', 'in-dpdp-children']) assert.match(control(id).instrument, /S\.O\. 5458\(E\) of 5 October 2026/, id);
});

test('a later date holds back only the duty that carries it', () => {
  for (const { pack } of [na, uk]) assert.match(pack.verificationRequired, /A duty that a control dates later is not due before that date.*this does not change the control's other duties\./);
});

test('texts read in Portuguese, Japanese and Chinese say that the English words are ours', () => {
  const foreign = reread.filter((s) => /\b(br-lgpd|jp-appi|cn-)/.test(s.note) && !/adequacy decision/.test(s.instrument));
  assert.ok(foreign.length >= 6);
  for (const s of foreign) assert.match(s.note, /in (Portuguese|Japanese|Chinese); the English words in this pack are ours/, s.instrument);
});

test('the packs claim a reading by software and nothing more', () => {
  for (const s of reread) assert.match(s.note, /^Read by software for /);
  for (const { pack } of [na, uk]) {
    assert.equal(pack.lastReviewed, null);
    assert.match(pack.verificationRequired, /Not legal advice\..*None of this is legal advice\./);
  }
  assert.doesNotMatch(JSON.stringify([na, uk]), /(reviewed|confirmed|approved|checked) by a (qualified )?(lawyer|DPO)/i);
});
