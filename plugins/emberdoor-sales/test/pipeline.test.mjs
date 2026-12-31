import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

function project(files, sales = config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-'));
  for (const [rel, body] of Object.entries({ '.emberdoor/config.json': { sales }, ...files })) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
const run = (script, dir, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', dir], { encoding: 'utf8', timeout: 20000 });
const is = (r, code, text) => { assert.equal(r.status, code, r.stdout + r.stderr); if (text) assert.match(r.stdout, text); };
const table = (head, ...rows) => `${head}\n${rows.join('\n')}\n`;

const config = {
  pipeline: { stages: ['lead', 'offer', 'won', 'lost'], open: ['lead', 'offer'], won: 'won', maxDaysInStage: { lead: 30, offer: 30 } },
  forecast: { categories: ['pipeline', 'commit', 'closed'], stageToCategory: { offer: 'commit', lead: 'pipeline', won: 'closed' }, backtestCategory: 'commit', wonCategory: 'closed', minClosedPeriods: 4, window: 4, metrics: { mrr: 'mrr', new: 'new', expansion: 'exp', contraction: 'con', churned: 'churn' } },
  answers: { maxEvidenceAgeDays: 90 },
};
const HEAD = 'deal,stage,owner,closeDate,amount,currency,contract,stageSince';
const good = 'D-1,offer,Ada,2027-01-31,1000.00,EUR,,2026-12-20';
const pipeline = (row, ...args) => run('check-pipeline.mjs', project({ 'd.csv': table(HEAD, row) }), '--export', 'd.csv', '--on', '2026-12-31', ...args);

test('each of the five pipeline checks: clean, found, and not measured', () => {
  is(pipeline(good), 0, /offer: D-1 11 day/);
  is(pipeline('D-1,maybe,Ada,2027-01-31,1,EUR,,2026-12-20'), 1, /\[stage\]/);
  is(pipeline('D-1,offer,,2026-12-01,1,EUR,,2026-12-20'), 1, /\[owner\][\s\S]*\[close-date\] the close date 2026-12-01 is past/);
  is(pipeline('D-1,offer,Ada,2027-01-31,a lot,,,2026-12-20'), 1, /\[amount\]/);
  is(pipeline('D-1,won,Ada,2026-12-01,1,EUR,,2026-12-20'), 1, /\[contract\]/);
  is(pipeline('D-1,offer,Ada,2027-01-31,1,EUR,,2026-10-01'), 1, /\[stage-age\] 91 days/);
  is(pipeline('D-1,offer,Ada,2027-01-31,1,EUR,,'), 2, /\[stage-age\]/);
  is(run('check-pipeline.mjs', project({}), '--export', 'd.csv'), 2);
  is(run('check-pipeline.mjs', project({ 'd.csv': table(HEAD, good) }, {}), '--export', 'd.csv'), 2, /no stage is assumed/);
  is(run('check-pipeline.mjs', project({ 'd.csv': 'deal\nD-1\n' }), '--export', 'd.csv'), 2, /no column/);
});

const quote = { deal: 'D-1', issuer: 'Example Srl', customer: 'Buyer Spa', number: '2027-1', plannedOn: '2027-01-10', description: 'Licence', currency: 'EUR', decimals: 2, net: '1000.00', tax: '0.00', taxNote: 'To be confirmed' };
const won = (row, q = quote) => run('won-to-intent.mjs', project({ 'd.csv': table(HEAD, row), 'q.json': q }), '--export', 'd.csv', '--quote', 'q.json');

test('a won deal gives a row the invoice-intent register accepts', () => {
  const r = won('D-1,won,Ada,2026-12-30,1000.00,EUR,contracts/d1.pdf,2026-12-30');
  is(r, 0);
  const d = JSON.parse(fs.readFileSync(new URL('../../emberdoor-accounting/registers/invoice-intents.json', import.meta.url), 'utf8'));
  const checked = checkRows(d, JSON.parse(r.stdout.slice(0, r.stdout.indexOf('\n}') + 2)).rows, { files: false, on: '2026-12-31' });
  assert.deepEqual([checked.code, checked.findings], [0, []]);
  is(won('D-1,offer,Ada,2027-01-31,1000.00,EUR,,2026-12-20'), 1);
  const { tax, ...without } = quote;
  is(won('D-1,won,Ada,2026-12-30,1000.00,EUR,c.pdf,2026-12-30', without), 2);
});

const periods = ['2026-08', '2026-09', '2026-10', '2026-11'];
const registry = { '.emberdoor/registers/metric-registry.json': { register: 'metric-registry', rows: ['mrr', 'new', 'exp', 'con', 'churn'].map((id) => ({ id })) } };
const books = (history, deal = 'D-9,offer,500,EUR,2027-01-15') => project({
  ...registry,
  'h.csv': table('period,category,amount,currency', ...history.map((p) => `${p},commit,110,EUR`)),
  'd.csv': table('deal,stage,amount,currency,closeDate', ...periods.map((p, i) => `W${i},won,100,EUR,${p}-10`), deal),
  's.csv': table('period,account,amount,currency', '2026-10,a,100,EUR', '2026-10,b,50,EUR', '2026-11,a,120,EUR', '2026-11,c,10,EUR'),
});
const forecast = (dir, ...extra) => run('forecast.mjs', dir, '--deals', 'd.csv', '--history', 'h.csv', '--subscriptions', 's.csv', '--on', '2026-12-31', ...extra);

test('the backtest prints the error of each closed period before any forecast', () => {
  const r = forecast(books(periods));
  is(r, 0, /2026-08: forecast 110, actual 100, error 10%/);
  is(r, 0, /mrr 130, new 10, exp 20, con 0, churn 50 \(2026-11\)[\s\S]*commit: 500/);
  is(forecast(books(periods, 'D-9,offer,500,,2027-01-15')), 1, /no currency code/);
  const only = forecast(books(periods), '--backtest');
  is(only, 0, /2026-11: forecast 110/);
  assert.doesNotMatch(only.stdout, /forecast by category/);
  const short = forecast(books(periods.slice(1)));
  is(short, 2, /no forecast is given/);
  assert.doesNotMatch(short.stdout, /forecast by category|commit:/);
});

const policy = { preparerUpToPercent: 10, bands: [{ upToPercent: 25, approvers: ['Grace Hopper', 'Ada'] }] };
const deal = (row, p = policy) => run('deal-check.mjs', project({ 'd.csv': table('deal,listPrice,price,preparer,approver', row), ...(p ? { 'p.json': p } : {}) }), '--deals', 'd.csv', '--policy', 'p.json');

test('a discount over the preparer\'s band needs another person of the right band', () => {
  is(deal('D-1,100,95,Ada,'), 0);
  is(deal('D-1,100,80,Ada,ada '), 1, /approved by the person who prepared it/);
  is(deal('D-1,100,80,Ada,Grace Hopper'), 0);
  is(deal('D-1,100,50,Ada,Grace Hopper'), 1, /above every band/);
  is(deal('D-1,100,95,Ada,', null), 2);
});

test('a proposal amount with no source is named', () => {
  const estimate = { schema: 'estimate.v1', expected: 12000, items: [] };
  const trace = (text) => run('proposal-trace.mjs', project({ 'p.md': text, 'e.json': estimate, 'b.json': { version: '3', rows: [{ price: 20, currency: 'EUR' }] } }), '--proposal', 'p.md', '--estimate', 'e.json', '--price-book', 'b.json', '--decimal', 'point');
  is(trace('Build: EUR 12,000. Seat: 20 €.'), 0, /version 3/);
  is(trace('Build: €13,500.'), 1, /13,500 EUR is in neither/);
  is(trace('A fair price.'), 2);
});

test('a price change is recorded with its change-impact manifest', () => {
  const book = JSON.stringify({ register: 'price-book', rows: [] });
  const sha = createHash('sha256').update(book).digest('hex');
  const check = (versions, files = {}) => run('check-price-versions.mjs', project({ '.emberdoor/registers/price-book.json': book, ...(versions ? { 'pricing/price-versions.json': { versions } } : {}), ...files }));
  const one = { version: '1', on: '2026-01-01', sha256: 'old' };
  is(check([{ ...one, sha256: sha }]), 0);
  is(check([one]), 1, /differs from version 1/);
  is(check([one, { version: '2', on: '2026-12-01', sha256: sha }]), 1, /no change-impact\.v1/);
  is(check([one, { version: '2', on: '2026-12-01', sha256: sha, impact: 'i.json' }], { 'i.json': { schema: 'change-impact.v1', producedBy: 'Ada', id: 'c1', change: { event: 'pricing-change', summary: 's' }, departments: [{ department: 'sales', artefacts: [{ path: 'a.md' }] }] } }), 0);
  is(check(null), 2);
});

test('willingness to pay comes from raw answers, never from percentages', () => {
  const plan = { method: 'highest-price', respondentColumn: 'who', priceColumn: 'price', currency: 'EUR', minResponses: 2 };
  const wtp = (text) => run('wtp.mjs', project({ 'r.csv': text, 'w.json': plan }), '--responses', 'r.csv', '--plan', 'w.json');
  is(wtp('who,price\na,10\nb,20\n'), 0, /20 EUR: 50\.0% would pay/);
  is(wtp('who,price\na,10\na,20\n'), 1);
  is(wtp('price,percent\n10,60\n20,40\n'), 2, /no column who/);
});

test('an answer without evidence, or with old evidence, is found', () => {
  const head = 'id,kind,question,answer,evidence,evidenceDate';
  const lint = (row) => run('answers-lint.mjs', project({ 'a.csv': table(head, row), 'ev.md': 'x' }), '--answers', 'a.csv', '--on', '2026-12-31');
  is(lint('Q1,mandatory,Encrypted?,yes,ev.md,2026-12-01'), 0);
  is(lint('Q1,mandatory,Encrypted?,yes,,'), 1, /no evidence/);
  is(lint('Q1,mandatory,Encrypted?,yes,ev.md,2026-01-01'), 1, /review/);
  is(lint('Q1,mandatory,Encrypted?,not evidenced,,'), 0, /for a person: Q1/);
  is(run('answers-lint.mjs', project({}), '--answers', 'a.csv'), 2);
});
