/** REQ-CONS-FIN-041: the rules of a call, the hours and the costs of a funded project. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const SOURCE = { title: 'Example call, section 6', url: 'https://example.org/call', checkedOn: '2026-01-02', expires: '2026-12-31' };
const rule = (id, more) => ({ id, call: 'EXAMPLE-2026', kind: 'category', name: id, eligible: 'yes', words: `An invented sentence about ${id}.`, source: SOURCE, ...more });
const RULES = [rule('services', { budget: '500.00' }), rule('fines', { eligible: 'no' }), rule('cap', { kind: 'ceiling', eligible: undefined, value: '60000' })];
const HOURS = { id: 'a', person: 'Ada Example', day: '2026-01-12', hours: '7.5', project: 'EXAMPLE-2026', activity: 'WP2', approvedBy: 'Bruno Example', approvedOn: '2026-01-31' };
const COST = { id: 'hosting', call: 'EXAMPLE-2026', category: 'services', description: 'Hosting', amount: '120.50', entry: '2', document: 'documents/hosting.txt' };

let n = 0;
/** The invented books with a funded project; `change` replaces whole registers, and null leaves one out. */
function run(script, change = {}, { args = [], hours = '7.5' } = {}) {
  const root = path.join(tmp, `g${n += 1}`);
  fs.cpSync(path.join(PLUGIN, 'test', 'fixtures', 'january-books'), root, { recursive: true });
  const all = { 'grant-call-rules': RULES, 'grant-timesheets': [HOURS], 'grant-costs': [COST], ...change };
  for (const [id, rows] of Object.entries(all)) {
    const file = path.join(root, '.emberdoor', 'registers', `${id}.json`);
    if (rows === null) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, JSON.stringify({ register: id, rows }));
  }
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ version: 1, accounting: { currency: 'EUR', decimals: 2 }, finance: { grants: { dailyCapacityHours: hours } } }));
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', script), '--root', root, '--on', '2026-03-15', ...args, '--json'], { encoding: 'utf8', timeout: 30_000 });
  const report = JSON.parse(r.stdout);
  return { code: r.status, report, rules: report.findings.map((f) => f.rule), said: r.stdout };
}
const without = (o, key) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const ALL = ['call-rules-check.mjs', 'timesheet-check.mjs', 'cost-statement-check.mjs'];

test('rules, hours and costs in order: 0 for all three', () => {
  for (const script of ALL) { const r = run(script); assert.equal(r.code, 0, `${script}: ${r.said}`); }
});

test('no rules file: 2 for all three, because nothing can be judged', () => {
  for (const script of ALL) assert.equal(run(script, { 'grant-call-rules': null }).code, 2, script);
});

test('a ceiling with no source, no value, no words or no day to read it again: 1', () => {
  for (const key of ['source', 'value', 'words']) assert.equal(run('call-rules-check.mjs', { 'grant-call-rules': [without(RULES[2], key)] }).code, 1, key);
  assert.deepEqual(run('call-rules-check.mjs', { 'grant-call-rules': [{ ...RULES[2], source: without(SOURCE, 'expires') }] }).rules, ['no-day-to-read-again']);
});

test('rules past their day: the cost statement fails with 1', () => {
  const r = run('cost-statement-check.mjs', { 'grant-call-rules': RULES.map((x) => ({ ...x, source: { ...SOURCE, expires: '2026-03-01' } })) });
  assert.equal(r.code, 1);
  assert.ok(r.rules.includes('source-expired'));
});

test('hours equal to the limit: 0; a quarter of an hour more, also over two projects: 1', () => {
  assert.equal(run('timesheet-check.mjs').code, 0);
  assert.deepEqual(run('timesheet-check.mjs', { 'grant-timesheets': [{ ...HOURS, hours: '7.75' }] }).rules, ['more-than-a-day']);
  assert.deepEqual(run('timesheet-check.mjs', { 'grant-timesheets': [HOURS, { ...HOURS, id: 'b', person: 'ada example', hours: '0.25', project: 'Other' }] }).rules, ['more-than-a-day']);
});

test('hours approved by the person who worked them, before the work, or by nobody: 1', () => {
  assert.deepEqual(run('timesheet-check.mjs', { 'grant-timesheets': [{ ...HOURS, approvedBy: 'Ada Example' }] }).rules, ['approved-by-the-same-person']);
  assert.deepEqual(run('timesheet-check.mjs', { 'grant-timesheets': [{ ...HOURS, approvedOn: '2026-01-11' }] }).rules, ['approved-before-the-work']);
  assert.equal(run('timesheet-check.mjs', { 'grant-timesheets': [without(HOURS, 'approvedBy')] }).code, 1);
});

test('work on a day off: 1', () => {
  assert.deepEqual(run('timesheet-check.mjs', { 'grant-timesheets': [HOURS, { ...HOURS, id: 'b', hours: '0', activity: 'Leave', absent: true }] }).rules, ['work-on-a-day-off']);
});

test('no limit chosen, or a month with no timesheet: 2', () => {
  assert.equal(run('timesheet-check.mjs', {}, { hours: null }).code, 2);
  assert.equal(run('timesheet-check.mjs', {}, { args: ['--period', '2026-02'] }).code, 2);
});

test('a cost the call does not pay for, or does not name: 1, with the line', () => {
  const r = run('cost-statement-check.mjs', { 'grant-costs': [{ ...COST, category: 'fines' }] });
  assert.equal(r.code, 1);
  assert.deepEqual(r.rules, ['not-eligible']);
  assert.equal(r.report.findings[0].at, 'cost hosting');
  assert.deepEqual(run('cost-statement-check.mjs', { 'grant-costs': [{ ...COST, category: 'travel' }] }).rules, ['category-not-in-the-call']);
});

test('a category the call leaves unclear: 2, with the question', () => {
  const r = run('cost-statement-check.mjs', { 'grant-call-rules': [{ ...RULES[0], eligible: 'unclear' }] });
  assert.equal(r.code, 2);
  assert.match(r.said, /What did the funder answer/);
});

test('a cost the ledger does not hold, or claimed twice: 1; no ledger: 2', () => {
  assert.deepEqual(run('cost-statement-check.mjs', { 'grant-costs': [{ ...COST, entry: '77' }] }).rules, ['entry-not-in-journal']);
  assert.deepEqual(run('cost-statement-check.mjs', { 'grant-costs': [COST, { ...COST, id: 'again' }] }).rules, ['more-than-booked']);
  assert.equal(run('cost-statement-check.mjs', { journal: null }).code, 2);
});

test('a category at its budget: 0; above it 1, and 0 with an amendment', () => {
  const at = (budget, more) => run('cost-statement-check.mjs', { 'grant-call-rules': [{ ...RULES[0], budget, ...more }] });
  assert.equal(at('120.50').code, 0);
  assert.deepEqual(at('120.49').rules, ['over-the-budget']);
  const amended = at('120.49', { amendment: 'documents/budget.txt' });
  assert.equal(amended.code, 0, amended.said);
  assert.match(amended.said, /An amendment is recorded/);
});

test('a budget nobody can read is not skipped, and hours are named by row, not by person', () => {
  assert.ok(run('cost-statement-check.mjs', { 'grant-call-rules': [{ ...RULES[0], budget: '12.000' }] }).rules.includes('unreadable-amount'));
  const r = run('timesheet-check.mjs', { 'grant-timesheets': [{ ...HOURS, hours: '7.75' }] });
  assert.doesNotMatch(r.said, /Ada/);
  assert.match(r.report.findings[0].at, /^a /);
});

test('no answer says that a project or a cost is eligible', () => {
  for (const script of ALL) assert.doesNotMatch(run(script).said, /is eligible for|are eligible/);
});
