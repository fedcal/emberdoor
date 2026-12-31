/** Job ads, pay bands, joiners and leavers, and applicant ranking (M28, REQ-K410B-032): exit 0, 1 and 2 for each check. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { signalListProblems, signalProblems } from '../../emberdoor-core/lib/signals.mjs';
import { payIn } from '../scripts/job-ad-check.mjs';
import { rankingLines } from '../scripts/screening-check.mjs';
import { description, project } from './helpers.mjs';

const ON = '2026-12-31';
const PROFILE = '.emberdoor/compliance/profile.json';
const EU = { [PROFILE]: '{"schema": "emberdoor-legal.profile", "confirmedBy": "Ada", "facts": {"markets.eu": true}}' };
const BAND = description('pay-bands').example[0];
const LEAVER = description('joiners-leavers').example[0];
const without = (row, ...fields) => Object.fromEntries(Object.entries(row).filter(([k]) => !fields.includes(k)));
const rules = (r) => r.findings.map((f) => f.rule).sort();

const AD = '# Backend engineer\n\nYou run our order service.\n\n## Pay\n\nEUR 52,000 - 60,000 gross per year.\n';
const ad = (text, { files = EU, bands, argv = [] } = {}) => project({ files: { 'ad.md': text, ...files }, rows: bands ? { 'pay-bands': bands } : {} }).script('job-ad-check.mjs', 'ad.md', ...argv);

test('job ad: pay given 0, no pay in the EU 1, unknown market or no ad 2', () => {
  assert.equal(ad(AD).code, 0);
  assert.deepEqual(rules(ad('# Backend engineer\n\nGreat team. We raised €20 million.\n')), ['no-pay']);
  assert.equal(ad('# Backend engineer\n', { files: { [PROFILE]: '{"markets.eu": false}' } }).code, 0, 'outside the EU nothing is asked');
  assert.deepEqual(rules(ad('# Backend engineer\n', { files: { [PROFILE]: '{"markets.eu": true}' } })), ['no-pay'], 'a flat profile counts too');
  assert.equal(ad(AD, { files: {} }).code, 2);
  assert.equal(ad(AD, { files: { [PROFILE]: '{"markets.eu": "unknown"}' } }).code, 2);
  assert.equal(project({ files: EU }).script('job-ad-check.mjs', 'none.md').code, 2);
});

test('job ad: a question on past pay is reported, a promise not to ask is not', () => {
  assert.deepEqual(rules(ad(`${AD}\nTell us your current salary.\n`)), ['past-pay']);
  assert.deepEqual(rules(ad(`${AD}\nIndica la RAL attuale.\n`)), ['past-pay']);
  assert.equal(ad(`${AD}\nWe never ask about your salary history.\n`).code, 0);
});

test('job ad: a range above its band exits 1, a role with no band says review', () => {
  assert.equal(ad(AD, { bands: [BAND] }).code, 0);
  assert.deepEqual(rules(ad(AD.replace('60,000', '65,001'), { bands: [BAND] })), ['outside-band']);
  assert.deepEqual(rules(ad(AD.replace('52,000', '49,999'), { bands: [BAND] })), ['outside-band']);
  assert.deepEqual(rules(ad(AD.replace('Backend', 'Frontend'), { bands: [BAND] })), ['review']);
  assert.equal(ad(AD.replace('year', 'month'), { bands: [BAND] }).code, 2, 'another period is not compared');
  const two = [BAND, { ...BAND, id: 'j', level: 'junior', min: 30000, max: 40000 }];
  assert.equal(ad(AD, { bands: two }).code, 2);
  assert.equal(ad(AD, { bands: two, argv: ['--level', 'senior'] }).code, 0);
  assert.equal(ad(AD, { bands: [{ ...BAND, min: 70000 }] }).code, 1, 'a wrong band is reported, not used');
});

test('job ad: figures as people write them', () => {
  const one = (s) => payIn(`Pay: ${s}`).map((p) => [p.min, p.max, p.currency, p.per]);
  assert.deepEqual(one('€40.000–50.000 per year'), [[40000, 50000, 'EUR', 'year']]);
  assert.deepEqual(one('40-50k € annual'), [[40000, 50000, 'EUR', 'year']]);
  assert.deepEqual(one('£35k'), [[35000, 35000, 'GBP', null]]);
  assert.deepEqual(one('€ 1.850,50 al mese'), [[1850.5, 1850.5, 'EUR', 'month']]);
  assert.deepEqual(one('$20 to $25 per hour'), [[20, 25, null, 'hour']]);
  assert.deepEqual(payIn('RAL 35.000 - 42.000 EUR'), [{ min: 35000, max: 42000, currency: 'EUR', per: 'year', line: 1 }]);
  assert.deepEqual(one('12.000 € lordi annui'), [[12000, 12000, 'EUR', 'year']]);
  assert.deepEqual(one('35.000,00 € - 42.000,00 € lordi'), [[35000, 42000, 'EUR', null]]);
  assert.deepEqual(one('we have 40 people and €5M of sales'), []);
});

test('joiners and leavers: access revoked by the last day 0, later or never 1, no register 2', () => {
  const run = (row) => project({ rows: { 'joiners-leavers': [row] } }).check('joiners-leavers', ON);
  assert.equal(run(LEAVER).code, 0);
  assert.deepEqual(rules(run({ ...LEAVER, doneOn: '2026-12-01' })), ['revoked-too-late']);
  assert.ok(rules(run(without(LEAVER, 'doneOn'))).includes('access-still-open'));
  assert.equal(run(without({ ...LEAVER, day: ON }, 'doneOn', 'evidence')).code, 0, 'the last day itself is not late');
  assert.deepEqual(rules(run({ ...LEAVER, what: 'equipment' })), ['leaver-without-access-row']);
  assert.equal(project({}).check('joiners-leavers', ON).code, 2);
});

test('a ranking prompt produces one signal.v1 for emberdoor-legal, and no ruling', () => {
  const prompt = 'You help our hiring team.\nRead the CVs below and rank the candidates from best to worst.\nReject anyone below 60 points.\n';
  const r = project({ files: { 'prompts/screen.md': prompt } }).script('screening-check.mjs', 'prompts');
  assert.equal(r.code, 1);
  assert.equal(r.signals.length, 1);
  const [signal] = r.signals;
  const schemaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'emberdoor-core', 'schemas');
  assert.deepEqual(validate(loadSchema('signal.v1', schemaDir).schema, signal, { schemaDir }), []);
  assert.deepEqual([...signalProblems(signal), ...signalListProblems(r.signals)], []);
  assert.equal(signal.suggestedOwner, 'emberdoor-legal');
  assert.match(signal.asksFor, /\?$/);
  assert.doesNotMatch(`${signal.claim} ${signal.asksFor}`, /high-risk|prohibited|illegal|unlawful|must not|compliant/i);
});

test('screening: other candidates, other sorting and a rule against ranking are not named; nothing to read is 2', () => {
  assert.deepEqual(rankingLines('The retriever ranks the candidates and the reranker scores them.'), []);
  assert.deepEqual(rankingLines('Our hiring guide. Do not rank candidates.'), []);
  assert.deepEqual(rankingLines('Job application form.\nSort the rows of the table by date.'), []);
  assert.equal(rankingLines('# recruiting\ncandidates.sort(key=score)').length, 1);
  assert.equal(rankingLines('Selezione del personale: assegna un punteggio a ogni candidato.').length, 1);
  assert.equal(project({ files: { 'src/a.py': 'print(1)\n' } }).script('screening-check.mjs', 'src').code, 0);
  assert.equal(project({ files: { 'src/a.png': 'x' } }).script('screening-check.mjs', 'src').code, 2);
  assert.equal(project({}).script('screening-check.mjs', 'none').code, 2);
  assert.equal(project({ files: { 'src/a.md': '' } }).script('screening-check.mjs', 'src').code, 2, 'only empty files');
  const personal = project({ files: { 'cv/x.txt': 'Applicant Maria Rossi, illness in 2024: score 3, reject' } }).script('screening-check.mjs', 'cv');
  assert.equal(personal.code, 1);
  assert.doesNotMatch(JSON.stringify(personal), /Rossi|illness/);
});
