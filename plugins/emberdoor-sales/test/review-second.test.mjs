// The second review of 2026-12-31: N2, N6, N8.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function project(files, sales = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-s-'));
  for (const [rel, body] of Object.entries({ '.emberdoor/config.json': { sales }, ...files })) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
const run = (script, dir, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', dir], { encoding: 'utf8', timeout: 20000 });
const is = (r, code, text) => { assert.equal(r.status, code, r.stdout + r.stderr); if (text) assert.match(r.stdout, text); };
const table = (head, ...rows) => `${head}\n${rows.join('\n')}\n`;

test('N2: an open deal with no close date is named, and --on must be a day', () => {
  const config = { forecast: { categories: ['commit', 'closed'], stageToCategory: { offer: 'commit', won: 'closed' }, wonCategory: 'closed', backtestCategory: 'commit', minClosedPeriods: 1, window: 4, metrics: { mrr: 'm', new: 'm', expansion: 'm', contraction: 'm', churned: 'm' } } };
  const forecast = (on, ...deals) => run('forecast.mjs', project({
    '.emberdoor/registers/metric-registry.json': { rows: [{ id: 'm' }] },
    'h.csv': table('period,category,amount,currency', '2026-11,commit,100,EUR'),
    'd.csv': table('deal,stage,amount,currency,closeDate', 'W,won,100,EUR,2026-11-10', ...deals),
    's.csv': table('period,account,amount,currency', '2026-11,a,1,EUR'),
  }, config), '--deals', 'd.csv', '--history', 'h.csv', '--subscriptions', 's.csv', '--on', on);
  is(forecast('2026-12-31'), 0);
  is(forecast('2026-12-31', 'Y,offer,500,EUR,'), 2, /Y: .*no close date/);
  is(forecast('31/12/2026'), 2, /--on/);
});

test('N6: a missing decision record is said, and the optional fields of adr.v1 are read', () => {
  const model = (name, kind) => ({ name, kind, who: 'w', unit: 'u', when: 'w', assumptions: 'a.json', unitEconomics: { m: 1 }, price: { claim: 'c', grade: 'B' }, whatWouldChangeThis: 'x' });
  const lint = (extra = {}) => run('monetisation-lint.mjs', project({ 'case/a.json': {}, 'case/monetisation.json': { models: [model('a', 'paid'), model('f', 'free')] }, ...extra }), 'case');
  is(lint(), 0, /no decision record/);
  const adr = { schema: 'adr.v1', producedBy: 'Ada', number: 1, title: 'Price', status: 'proposed', date: '2026-12-31', context: 'c', options: [{ name: 'a', pros: [], cons: [] }, { name: 'b', pros: [], cons: [] }], decision: 'a' };
  is(lint({ 'case/adr.json': { ...adr, deciders: ['Ada'], supersedes: null } }), 0);
  is(lint({ 'case/adr.json': { ...adr, deciders: 'me' } }), 1, /deciders/);
});

test('N8: a space before three digits and a word after them can be read two ways', () => {
  const trace = (text) => run('proposal-trace.mjs', project({ 'p.md': text, 'b.json': { version: '1', rows: [{ price: 20, currency: 'EUR' }, { price: 12000, currency: 'EUR' }] } }), '--proposal', 'p.md', '--price-book', 'b.json');
  is(trace('A seat at €20 100 times.'), 2, /two ways/);
  is(trace('Total 12 000 € per year.'), 0);
  is(trace('Total € 12 000.'), 0);
});
