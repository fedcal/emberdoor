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
const LEAVER = description('joiners-leavers.json').example[0];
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

test('job ad: pay in Italian words, under its label, and money that is not the pay', () => {
  const all = (s) => payIn(s).map((p) => [p.min, p.max, p.currency, p.per]);
  assert.deepEqual(all('Stipendio: da 1.500 a 1.800 euro lordi al mese'), [[1500, 1800, 'EUR', 'month']]);
  assert.deepEqual(all('Offriamo da 1.500 a 1.800 euro lordi al mese.'), [[1500, 1800, 'EUR', 'month']]);
  assert.deepEqual(all('Retribuzione tra 28.000 e 32.000 euro annui'), [[28000, 32000, 'EUR', 'year']]);
  assert.deepEqual(all('Salary:\n40,000 to 45,000 euros a year'), [[40000, 45000, 'EUR', 'year']]);
  assert.deepEqual(all('**Salary:**\n\n- £35,000 per year'), [[35000, 35000, 'GBP', 'year']]);
  assert.deepEqual(all('Retribuzione:\n€ 1.850,50 al mese'), [[1850.5, 1850.5, 'EUR', 'month']]);
  assert.deepEqual(all('RAL: 30-35k'), [[30000, 35000, null, 'year']]);
  assert.deepEqual(all('RAL 30.000/35.000 €'), [[30000, 35000, 'EUR', 'year']]);
  assert.deepEqual(all('Compenso: 25 €/ora'), [[25, 25, 'EUR', 'hour']]);
  assert.deepEqual(all('Salary € 40,000 to € 45,000 a year, plus a bonus of 500 €'), [[40000, 45000, 'EUR', 'year']], 'the bonus beside it is not the pay');
  for (const s of ['You will grow gross revenue to € 500.000.', 'Competitive salary. Referral bonus of 500 €.', 'Retribuzione interessante, buoni pasto da 8 €.', 'Salary: competitive\nWe raised € 20,000 for charity.',
    'Stipendio competitivo e welfare aziendale di 1.000 euro', 'Fatturato lordo di 500.000 euro']) assert.deepEqual(all(s), [], s);
  for (const s of ['Our customers pay from €99 per month.', 'Good pay and a €1,500 laptop.', 'Stipendio competitivo e 200 euro al mese di rimborso.', 'I clienti pagano 99 euro al mese, lo stipendio è buono.', 'Competitive salary, €500 for equipment.',
    'Salary: competitive, with €50 per month towards expenses', 'Ottima retribuzione, un computer da 1.500 euro.', 'Retribuzione da definire, 300 euro per attrezzatura.']) assert.deepEqual(all(s), [], s);
  for (const s of ['Salary €40,000 a year and benefits', 'Salary for our customer success role: €40,000 a year', 'Retribuzione: 40.000 euro annui con benefit', 'Laptop, phone and a salary of €40,000 a year', 'Retribuzione 40.000 euro all\'anno e rimborso spese']) assert.equal(all(s)[0]?.[0], 40000, s);
  // The thing is named after the pay because the job is about it, or because it is another offer.
  for (const [s, min] of [['Salary: £45,000 - desk based role', 45000], ['Salary €45,000 for a desk-based role', 45000], ['Salary: €40,000 - phone support position', 40000], ['RAL 35.000 euro - scrivania in sede', 35000],
    ['Salary: €40,000 (desk based)', 40000], ['We offer a gross €40,000 for a desk job', 40000], ['Good pay: we offer €38,000 for a phone support role', 38000], ['Salary €40,000 a year - laptop provided', 40000], ['Retribuzione: 30.000 euro per un lavoro da scrivania', 30000], ['Stipendio: 1.500 euro, computer incluso', 1500], ['Pay €40,000 - expenses reimbursed', 40000], ['Salary: €40,000 a year - benefits', 40000]]) assert.equal(all(s)[0]?.[0], min, s);
  for (const s of ['Good pay and a €1,500 desk.', 'Competitive salary and €300 for a desk or a phone', 'Great pay, €800 (phone)', 'Salary: competitive - €1,000 laptop', 'Pay: €500 bonus', 'Ottimo stipendio e 400 euro per una scrivania']) assert.deepEqual(all(s), [], s);
  assert.deepEqual(all('Paga oraria: 12,50 euro'), [[12.5, 12.5, 'EUR', 'hour']]);
  assert.deepEqual(rules(ad('# Backend\n\nCompetitive salary. Referral bonus of 500 €\n')), ['no-pay']);
});

test('job ad: a demand for past pay is seen even beside a "no"', () => {
  for (const s of ['No CV without your current salary.', 'Do not forget to state your current salary.', 'Non dimenticare di indicare la retribuzione attuale.', 'Ultima busta paga richiesta.']) assert.deepEqual(rules(ad(`${AD}\n${s}\n`)), ['past-pay'], s);
  for (const s of ['We do not ask for your current salary.', 'Non chiediamo la RAL attuale.', 'Please do not send your salary history.']) assert.equal(ad(`${AD}\n${s}\n`).code, 0, s);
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

test('screening: a plain request to rank applicants is seen, in English, Italian and code', () => {
  for (const text of ['Rank the candidates from best to worst for the Backend role.', 'For each CV give a mark from 1 to 10 and drop the weak ones', 'Compare these applicants and tell me who to hire',
    'Choose the top three candidates.', 'Tell me which candidate to hire', 'Which applicant should we hire?', 'Order the applicants by fit', 'Give each CV a percentage match',
    'Assegna un punteggio a ogni candidatura', 'Leggi le candidature e ordinale per merito', 'Scegli le migliori candidature', 'Dimmi quale candidato assumere', 'Scegli i primi tre candidati', 'Elimina i candidati senza laurea',
    'SELECT * FROM applicants ORDER BY fit', 'Grade every applicant.', 'Which of these candidates is the best?', 'Pick the top 3 candidates.', 'Valuta i curriculum e dimmi chi sono i migliori', 'Confronta i candidati e dimmi chi assumere',
    'Dai un voto da 1 a 10 a ogni curriculum', 'Metti in ordine i candidati dal migliore al peggiore', 'candidateScore = model(cv)', 'def score_candidate(resume):', 'applicantRanking.push(x)', 'rankCVs(list)']) {
    assert.equal(rankingLines(text).length, 1, text);
  }
});

test('screening: a file named after a person is named by its place, not by its name', () => {
  const r = project({ files: { 'cv/CV Mario Rossi.txt': 'Rank the candidates from best to worst.', 'cv/screen.md': 'Rank the applicants.' } }).script('screening-check.mjs', 'cv');
  assert.equal(r.code, 1);
  assert.doesNotMatch(JSON.stringify(r), /Rossi/);
  assert.match(JSON.stringify(r), /cv\/\(name not printed, file 1 of 2 in name order\):1/);
  assert.match(JSON.stringify(r), /cv\/screen\.md:1/);
});

test('screening: other candidates, other sorting and a rule against ranking are not named; nothing to read is 2', () => {
  assert.deepEqual(rankingLines('The retriever ranks the candidates and the reranker scores them.'), []);
  assert.deepEqual(rankingLines('Release candidate 2 is rated stable. Sort the candidates by build date.'), []);
  assert.deepEqual(rankingLines('Presidential candidates are ranked by votes.'), []);
  for (const text of ['Our hiring guide. Do not rank candidates.', 'Never score or compare applicants.', 'Non valutare i candidati con uno strumento.', 'Non ordinare i candidati per punteggio.', 'Cancella le candidature dopo sei mesi.', 'Invia la tua candidatura entro maggio.']) assert.deepEqual(rankingLines(text), [], text);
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
