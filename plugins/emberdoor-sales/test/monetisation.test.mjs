import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const model = (name, over = {}) => ({ name, kind: 'paid', who: 'teams', unit: 'seat', when: 'monthly', assumptions: 'a.json', unitEconomics: { margin: 0.7 }, price: { claim: 'c1', grade: 'B' }, whatWouldChangeThis: 'churn', ...over });
const free = model('free', { kind: 'free', price: undefined });
function run(models, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'money-'));
  for (const [f, body] of Object.entries({ 'a.json': {}, ...(models ? { 'monetisation.json': { models } } : {}), ...extra })) fs.writeFileSync(path.join(dir, f), JSON.stringify(body));
  return spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/monetisation-lint.mjs', import.meta.url)), dir], { encoding: 'utf8', timeout: 20000 });
}
const is = (r, code, text) => { assert.equal(r.status, code, r.stdout + r.stderr); if (text) assert.match(r.stdout, text); };

test('options on shared assumptions, one of them free, no price on opinion', () => {
  const two = [model('seat'), model('usage'), free];
  is(run(two), 0);
  is(run([model('seat', { price: { claim: 'c1', grade: 'D' } }), free]), 1, /PRICE_ON_OPINION/);
  is(run([model('seat', { assumptions: 'b.json' }), free], { 'b.json': {} }), 1, /ASSUMPTIONS_DIFFER/);
  is(run([model('seat'), model('usage')]), 1, /NO_FREE_MODEL/);
  is(run(null), 2);
});

test('an accepted pricing decision carries its change-impact manifest', () => {
  const adr = { schema: 'adr.v1', producedBy: 'Ada', number: 1, title: 'Price', status: 'accepted', date: '2026-12-31', context: 'c', options: [{ name: 'a', pros: [], cons: [] }, { name: 'b', pros: [], cons: [] }], decision: 'a' };
  const manifest = { schema: 'change-impact.v1', producedBy: 'Ada', id: 'c1', change: { event: 'pricing-change', summary: 's' }, departments: [{ department: 'sales', artefacts: [{ path: 'a.md' }] }] };
  is(run([model('seat'), free], { 'adr.json': adr }), 1, /NO_CHANGE_IMPACT/);
  is(run([model('seat'), free], { 'adr.json': adr, 'change-impact.json': manifest }), 0);
});
