// The review of 2026-12-31 on wave/customers: each test is one reproduction.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function project(files, sales = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-r-'));
  for (const [rel, body] of Object.entries({ '.emberdoor/config.json': { sales }, ...files })) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
const run = (script, dir, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', dir], { encoding: 'utf8', timeout: 20000 });
const is = (r, code, text) => { assert.equal(r.status, code, r.stdout + r.stderr); if (text) assert.match(r.stdout, text); };
const table = (head, ...rows) => `${head}\n${rows.join('\n')}\n`;

const forecastConfig = { forecast: { categories: ['pipeline', 'commit', 'closed'], stageToCategory: { offer: 'commit', lead: 'pipeline', won: 'closed' }, wonCategory: 'closed', backtestCategory: 'commit', minClosedPeriods: 1, window: 4, metrics: { mrr: 'm', new: 'm', expansion: 'm', contraction: 'm', churned: 'churn' } } };
const forecast = (history, { deals = ['W,won,100,EUR,2026-11-10'], config = forecastConfig, extra = [] } = {}) => run('forecast.mjs', project({
  '.emberdoor/registers/metric-registry.json': { rows: [{ id: 'm' }, { id: 'churn' }] },
  'h.csv': table('period,category,amount,currency', ...history),
  'd.csv': table('deal,stage,amount,currency,closeDate', ...deals),
  's.csv': table('period,account,amount,currency', '2026-10,a,100,EUR', '2026-11,a,0,EUR'),
}, config), '--deals', 'd.csv', '--history', 'h.csv', '--subscriptions', 's.csv', '--on', '2026-12-31', ...extra);

test('H4: the backtest compares one category, and refuses what it cannot place', () => {
  is(forecast(['2026-11,pipeline,900,EUR', '2026-11,commit,100,EUR']), 0, /2026-11: forecast 100, actual 100, error 0%/);
  is(forecast(['2026-11,commit,150,EUR'], { deals: ['W1,won,50,EUR,2026-11-10', 'W2,won,100,EUR,10/11/2026'] }), 2, /10\/11\/2026/);
  is(forecast(['2026-11,commit,100,EUR', '2026-11,best,5,EUR']), 2, /best/);
  is(forecast(['2026-11,commit,100,EUR', '2026-11,commit,100,EUR']), 1, /twice/);
  is(forecast(['2026-11,commit,1.000,EUR']), 2, /1\.000/);
  is(forecast(['2026-11,commit,100,EUR'], { config: { forecast: { ...forecastConfig.forecast, backtestCategory: 'none' } } }), 2, /backtestCategory/);
});

test('L3 and M2: an account that drops to zero churned; --json keeps the figures', () => {
  is(forecast(['2026-11,commit,100,EUR']), 0, /churn 100 \(2026-11\)/);
  const got = JSON.parse(forecast(['2026-11,commit,100,EUR'], { extra: ['--json'] }).stdout);
  assert.equal(got.backtest[0].forecast, 100);
  assert.match(got.lines.join('\n'), /recurring revenue/);
});

test('M2: --json keeps the invoice-intent row', () => {
  const quote = { deal: 'D-1', issuer: 'a', customer: 'b', number: '1', plannedOn: '2027-01-10', description: 'd', currency: 'EUR', decimals: 2, net: '10.00', tax: '0.00' };
  const r = run('won-to-intent.mjs', project({ 'd.csv': table('deal,stage,amount,currency,contract', 'D-1,won,10.00,EUR,c.pdf'), 'q.json': quote }), '--export', 'd.csv', '--quote', 'q.json', '--json');
  assert.equal(JSON.parse(r.stdout).intents[0].total, '10.00');
});

test('H5: an amount is read with its currency, in either number style, or not at all', () => {
  const estimate = { schema: 'estimate.v1', currency: 'EUR', expected: 12000, items: [{ label: 'a', unit: 'eur', likely: 1 }] };
  const trace = (text, extra = [], e = estimate) => run('proposal-trace.mjs', project({ 'p.md': text, 'e.json': e, 'b.json': { version: '1', rows: [{ price: 20, currency: 'EUR' }] } }), '--proposal', 'p.md', '--estimate', 'e.json', '--price-book', 'b.json', ...extra);
  is(trace('Total € 12.000,00'), 0);
  is(trace('Total EUR 12,000.00'), 0);
  is(trace('Total 12 000 €'), 0);
  is(trace('Total 12.000 €'), 2, /--decimal/);
  is(trace('Total 12.000 €', ['--decimal', 'comma']), 0);
  is(trace('Total 12.000 €', ['--decimal', 'point']), 1, /12\.000 EUR/);
  is(trace('Total € 13.000,00'), 1, /13\.000,00 EUR/);
  is(trace('Seat USD 20'), 1, /20 USD/);
  is(trace('Total €12k'), 2, /12k/);
  is(trace('€ 40', [], { ...estimate, expected: 1, items: [{ label: 'a', unit: 'hours', likely: 40 }] }), 1);
});

test('M1: a stage that is not in the list cannot switch a check off', () => {
  const deals = table('deal,stage,owner,closeDate,amount,currency,contract,stageSince', 'D-1,lead,,2020-01-01,1,EUR,,2026-12-20');
  const check = (pipeline) => run('check-pipeline.mjs', project({ 'd.csv': deals }, { pipeline }), '--export', 'd.csv', '--on', '2026-12-31');
  is(check({ stages: ['lead', 'won'], open: ['Lead'], won: 'won', maxDaysInStage: { lead: 30 } }), 2, /Lead/);
  is(check({ stages: ['lead', 'won'], open: ['lead'], won: 'Won', maxDaysInStage: { lead: 30 } }), 2, /Won/);
});

test('M10 and box 18: a manifest and a decision are read by their shape, not by a word', () => {
  const adr = { schema: 'adr.v1', producedBy: 'Ada', number: 1, title: 'Price', status: 'accepted', date: '2026-12-31', context: 'c', options: [{ name: 'a', pros: [], cons: [] }, { name: 'b', pros: [], cons: [] }], decision: 'a' };
  const manifest = { schema: 'change-impact.v1', producedBy: 'Ada', id: 'c1', change: { event: 'pricing-change', summary: 's' }, departments: [{ department: 'sales', artefacts: [{ path: 'a.md' }] }] };
  const model = (name, kind) => ({ name, kind, who: 'w', unit: 'u', when: 'w', assumptions: 'a.json', unitEconomics: { m: 1 }, price: { claim: 'c', grade: 'B' }, whatWouldChangeThis: 'x' });
  const lint = (extra) => run('monetisation-lint.mjs', project({ 'case/a.json': {}, 'case/monetisation.json': { models: [model('a', 'paid'), model('f', 'free')] }, ...extra }), 'case');
  is(lint({ 'case/adr.json': adr, 'case/change-impact.json': manifest }), 0);
  is(lint({ 'case/adr.json': { schema: 'adr.v1', status: 'proposed' } }), 1, /ADR_INVALID.*context/);
  is(lint({ 'case/adr.json': { ...adr, options: [adr.options[0]] } }), 1, /ADR_INVALID.*options/);
  is(lint({ 'case/adr.json': adr, 'case/change-impact.json': { schema: 'change-impact.v1' } }), 1, /NO_CHANGE_IMPACT/);
  const book = '{"rows":[]}';
  const sha = createHash('sha256').update(book).digest('hex');
  const versions = (second, impact) => run('check-price-versions.mjs', project({ '.emberdoor/registers/price-book.json': book, 'i.json': impact, 'pricing/price-versions.json': { versions: [{ version: '1', on: '2026-06-01', sha256: 'x' }, { version: '2', on: second, sha256: sha, impact: 'i.json' }] } }));
  is(versions('2026-12-01', manifest), 0);
  is(versions('2026-12-01', { schema: 'change-impact.v1' }), 1, /no change-impact/);
  is(versions('2026-01-01', manifest), 1, /earlier than/);
});

test('M11: a person who answered twice is named by row, never by address', () => {
  const plan = { method: 'highest-price', respondentColumn: 'who', priceColumn: 'price', currency: 'EUR', minResponses: 1 };
  const r = run('wtp.mjs', project({ 'r.csv': table('who,price', 'ada@example.com,10', 'ada@example.com,20'), 'w.json': plan }), '--responses', 'r.csv', '--plan', 'w.json');
  is(r, 1, /row 3/);
  assert.doesNotMatch(r.stdout, /ada@/);
});

test('M13 and L4: no preparer, and the questionnaire as its own evidence', () => {
  const deal = run('deal-check.mjs', project({ 'd.csv': table('deal,listPrice,price,preparer,approver', 'D-1,100,80,,Grace'), 'p.json': { preparerUpToPercent: 10, bands: [{ upToPercent: 25, approvers: ['Grace'] }] } }), '--deals', 'd.csv', '--policy', 'p.json');
  is(deal, 1, /no preparer/);
  const self = run('answers-lint.mjs', project({ 'a.csv': table('id,kind,question,answer,evidence,evidenceDate', 'Q,mandatory,q,yes,a.csv,2026-12-01') }, { answers: { maxEvidenceAgeDays: 90 } }), '--answers', 'a.csv', '--on', '2026-12-31');
  is(self, 1, /questionnaire itself/);
});

test('the contract shapes these checks rely on are those of the kernel schemas', async () => {
  const { ADR, CHANGE_IMPACT } = await import('../lib/contracts.mjs');
  const schema = (id) => JSON.parse(fs.readFileSync(new URL(`../../emberdoor-core/schemas/${id}.schema.json`, import.meta.url), 'utf8'));
  const adr = schema('adr.v1');
  assert.deepEqual([...ADR.fields].sort(), Object.keys(adr.properties).sort());
  assert.deepEqual([...ADR.required].sort(), [...adr.required].sort());
  assert.deepEqual(ADR.status, adr.properties.status.enum);
  assert.deepEqual([...CHANGE_IMPACT.required].sort(), Object.keys(schema('change-impact.v1').properties).sort());
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.equal(read('../lib/contracts.mjs'), read('../../emberdoor-support/lib/contracts.mjs'));
});
