// The review of 2026-12-31 on wave/customers: each test is one reproduction.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'support-r-'));
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
const run = (script, files, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', project(files)], { encoding: 'utf8', timeout: 20000 });
const is = (r, code, text) => { assert.equal(r.status, code, r.stdout + r.stderr); if (text) assert.match(r.stdout, text); };

const policy = { 'policy/r.md': 'version: 3\n' };
const macro = (body, name = 'm.md') => run('check-policy-refs.mjs', { ...policy, [`macros/${name}`]: body }, '--path', 'macros');

test('M6: each statement has its own reference, and ordinary ways of writing are read', () => {
  is(macro('Refund within 14 days.\npolicy: policy/r.md@3\n\nThe plan costs €12.'), 1, /price/);
  is(macro('## Refunds\n\nRefund within 14 days.\n\npolicy: policy/r.md@3\n\n## Price\n\nIt costs EUR 12.'), 1, /price/);
  is(macro('Refund within 14 days.\n\npolicy: policy/r.md@3'), 0);
  for (const text of ['It is EUR 12 a month.', 'Rimborso entro 14 gg.', 'You have a fortnight to return it.', 'Cancel your subscription within 30 days.']) is(macro(text), 1);
  is(macro('Run `echo $1` first. To cancel a running export press Stop. Files are kept for 7 days.'), 0);
  is(macro('id,text\n1,Refund within 14 days.\n', 'm.csv'), 1);
  is(macro('x', 'm.docx'), 2, /m\.docx/);
});

const calendar = (targets) => ({ from: '2026-01-01', to: '2026-12-31', holidays: [], week: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri'].map((d) => [d, ['09:00', '17:00']])), targets: { high: targets } });
const sla = (targets, row) => run('sla-breaches.mjs', { 'c.json': calendar(targets), 't.csv': `id,priority,opened,firstResponse,resolved\n${row}\n` }, '--tickets', 't.csv', '--calendar', 'c.json', '--now', '2026-12-31 17:00');

test('M7: nothing measured is not a clean result', () => {
  is(sla({ resolution: 8 }, 'T,high,2026-11-02 09:00,,2026-12-02 09:00'), 2, /resolution/);
  is(sla({ firstResponseHours: 4, resolutionHours: 8 }, 'T,high,2026-11-02 09:00,,2026-11-02 10:00'), 2, /not recorded/);
  const late = sla({ firstResponseHours: 4 }, 'T,high,2026-11-02 09:00,,2026-12-02 09:00');
  is(late, 2, /not recorded/);
  assert.doesNotMatch(late.stdout, /still open/);
});

test('M10: a change reaches a department only when the manifest lists its files', () => {
  const rule = { id: 'expiry', kind: 'expiry', value: '12', clause: '4.2' };
  const check = (impact) => run('check-loyalty-terms.mjs', { 'terms.md': '4.2. x', 'i.json': impact, 'loyalty-terms.json': { termsFile: 'terms.md', rules: [rule], previous: [{ ...rule, value: '24' }], impact: 'i.json' } });
  const manifest = (...names) => ({ schema: 'change-impact.v1', producedBy: 'Ada', id: 'c', change: { event: 'policy-change', summary: 'not told: accounting, illegal, support' }, departments: names.map((d) => ({ department: d, artefacts: [{ path: `${d}.md` }] })) });
  is(check(manifest('accounting', 'legal', 'support')), 0);
  is(check(manifest('sales')), 1, /nothing of accounting/);
  is(check({ schema: 'change-impact.v1', departments: ['accounting', 'legal', 'support'] }), 1, /no change-impact/);
});

test('M9: synthetic written as a word is not read as false', () => {
  const stage = { id: 'b', owner: 'd', metric: 'm', pains: [{ text: 'x', evidence: 'e', grade: 'B', synthetic: 'true' }] };
  is(run('check-journey.mjs', { 'dep.json': { departments: [{ id: 'd' }] }, '.emberdoor/registers/metric-registry.json': { rows: [{ id: 'm' }] }, 'journey.json': { segments: [{ id: 's', stages: [stage] }] } }, '--departments', 'dep.json'), 2, /synthetic/);
});

test('M9: a number written the Italian way is not read as a smaller one', () => {
  const model = { intervalMinutes: 30, ahtSeconds: 180, serviceLevel: { share: 0.8, withinSeconds: 20 }, shrinkage: 0.3, occupancyCap: 0.85 };
  is(run('staffing.mjs', { 'm.json': model, 'a.csv': 'interval,contacts\n9,1.000\n' }, '--arrivals', 'a.csv', '--model', 'm.json'), 2, /1\.000/);
});
