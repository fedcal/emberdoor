import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

export function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'support-'));
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
const run = (script, dir, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', dir], { encoding: 'utf8', timeout: 20000 });
const is = (r, code, text) => { assert.equal(r.status, code, r.stdout + r.stderr); if (text) assert.match(r.stdout, text); };

test('a macro with a refund period and no policy reference is found', () => {
  const policy = { 'policy/refunds.md': 'version: 3\nRefunds within 14 days.\n' };
  const check = (macro) => run('check-policy-refs.mjs', project({ ...policy, 'macros/refund.md': macro }), '--path', 'macros');
  is(check('You can ask for a refund within 14 days.'), 1, /refund or return period/);
  is(check('Puoi chiedere il rimborso entro 14 giorni.'), 1);
  is(check('The plan costs €12 a month.'), 1, /a price/);
  is(check('You can ask for a refund within 14 days.\npolicy: policy/refunds.md@3'), 0);
  is(check('Refund within 14 days. policy: policy/refunds.md@2.'), 1, /version 3/);
  is(check('Refund within 14 days. policy: policy/none.md@1'), 1, /does not exist/);
  is(check('We answer within 2 days.'), 0);
  is(run('check-policy-refs.mjs', project(policy), '--path', 'macros'), 2);
});

const calendar = {
  from: '2026-01-01', to: '2026-12-31', holidays: ['2026-12-08'],
  week: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri'].map((d) => [d, ['09:00', '17:00']])),
  targets: { high: { resolutionHours: 8 } },
};
// Monday 7 December 16:00 to Wednesday 9 December: the 8th is a holiday.
const tickets = (resolved) => `id,priority,opened,firstResponse,resolved\nT-1,high,2026-12-07 16:00,,${resolved}\n`;
const sla = (files, ...args) => run('sla-breaches.mjs', project(files), '--tickets', 't.csv', '--calendar', 'c.json', ...args);

test('a breach across a public holiday is computed in business hours', () => {
  is(sla({ 'c.json': calendar, 't.csv': tickets('2026-12-09 16:00') }), 0);
  is(sla({ 'c.json': calendar, 't.csv': tickets('2026-12-09 16:01') }), 1, /8\.02 business hours/);
  is(sla({ 'c.json': { ...calendar, holidays: [] }, 't.csv': tickets('2026-12-09 16:00') }), 1, /16 business hours/);
  is(sla({ 'c.json': calendar, 't.csv': tickets('') }, '--now', '2026-12-10 09:00'), 1, /still open/);
});

test('a missing calendar, or a day outside it, is not measured', () => {
  is(sla({ 't.csv': tickets('2026-12-09 16:00') }), 2, /c\.json does not exist/);
  is(run('sla-breaches.mjs', project({ 't.csv': tickets('') }), '--tickets', 't.csv'), 2, /no --calendar/);
  is(sla({ 'c.json': calendar, 't.csv': tickets('2027-01-04 10:00') }), 2, /outside the calendar/);
});

const weights = { version: '1', total: 100, atRiskBelow: 50, components: [{ column: 'usage', metric: 'active-days', weight: 60 }, { column: 'tickets', metric: 'ticket-load', weight: 40 }] };
const registry = { '.emberdoor/registers/metric-registry.json': { register: 'metric-registry', rows: [{ id: 'active-days' }, { id: 'ticket-load' }] } };
const health = (w, csv, reg = registry) => run('health-score.mjs', project({ ...reg, 'w.json': w, 'a.csv': csv }), '--accounts', 'a.csv', '--weights', 'w.json');

test('health: every component is listed, and weights that do not sum are not measured', () => {
  is(health(weights, 'account,usage,tickets\nacme,80,50\n'), 0, /acme: 68 = usage 80 x 60 \+ tickets 50 x 40/);
  is(health(weights, 'account,usage,tickets\nacme,20,50\n'), 1, /32 is under 50/);
  is(health({ ...weights, total: 90 }, 'account,usage,tickets\nacme,80,50\n'), 2, /sum to 100/);
  is(health(weights, 'account,usage,tickets\nacme,80,\n'), 2);
  is(health(weights, 'account,usage,tickets\nacme,80,50\n', {}), 2, /metric registry/);
});

const model = { intervalMinutes: 30, ahtSeconds: 180, serviceLevel: { share: 0.8, withinSeconds: 20 }, shrinkage: 0.3, occupancyCap: 0.85 };
const staff = (m, csv) => run('staffing.mjs', project({ 'm.json': m, 'a.csv': csv }), '--arrivals', 'a.csv', '--model', 'm.json');

test('staffing matches figures computed apart, with the factorial form of Erlang C', () => {
  // 100 contacts: load 10, 14 people, 88.8% answered, 20 rostered. 30 contacts: load 3, 5, 81.1%, 8.
  is(staff(model, 'interval,contacts\n09:00,100\n09:30,30\n'), 0, /09:00: 100 contacts, load 10\.00, 14 on the queue \(answers 88\.8%, occupancy 71\.4%\), 20 to roster[\s\S]*09:30: .*5 on the queue \(answers 81\.1%.*8 to roster/);
  is(staff(model, 'interval,contacts,scheduled\n09:00,100,19\n'), 1, /19 rostered, 20 needed/);
  const { occupancyCap, ...rest } = model;
  is(staff(rest, 'interval,contacts\n09:00,100\n'), 2, /occupancyCap/);
  is(staff(model, 'interval,contacts\n09:00,many\n'), 2);
});
