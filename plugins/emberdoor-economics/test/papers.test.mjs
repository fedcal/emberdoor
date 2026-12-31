/** REQ-CONS-FIN-021, -022, -042: clean checks kept as workpapers, and the signal of a week below zero (ROADMAP M122). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = path.resolve(PLUGIN, '..', 'emberdoor-core');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'papers-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
function project(fixture) {
  const root = path.join(tmp, `p${n += 1}`);
  fs.cpSync(path.join(PLUGIN, 'test', 'fixtures', fixture), root, { recursive: true });
  const node = (file, args) => {
    const r = spawnSync(process.execPath, [file, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
    return { code: r.status, out: r.stdout, all: r.stdout + r.stderr };
  };
  const file = (rel) => path.join(root, rel);
  const json = (rel) => JSON.parse(fs.readFileSync(file(rel), 'utf8'));
  return {
    file, json,
    run: (script, ...args) => node(path.join(PLUGIN, 'scripts', script), ['--root', root, ...args]),
    core: (script, ...args) => node(path.join(CORE, 'scripts', script), args),
    rows: (id, change) => { const f = `.emberdoor/registers/${id}.json`; const doc = json(f); fs.writeFileSync(file(f), JSON.stringify({ ...doc, rows: change(doc.rows) })); },
    kept: () => (fs.existsSync(file('.emberdoor/workpapers')) ? fs.readdirSync(file('.emberdoor/workpapers')) : []),
  };
}
const paperIn = (r) => { const at = /workpaper: (\S+\.json)/.exec(r.out)?.[1]; assert.ok(at, r.all); return at; };

const PLAN = '.emberdoor/economics/cash-plan.json';
const FORECAST = '.emberdoor/economics/cash-forecast.json';
function forecast(lines) {
  const p = project('thirteen-weeks');
  if (lines) fs.writeFileSync(p.file(PLAN), JSON.stringify({ ...p.json(PLAN), lines }));
  assert.equal(p.run('cash-forecast.mjs').code, 0);
  return p;
}
const BELOW = [{ id: 'out', name: 'Supplier', direction: 'out', amount: 7000, first: '2027-01-12', driver: 'order 2' }];

test('021.2: the forecast becomes a workpaper that verifies, and its check still answers 0', () => {
  const p = forecast();
  const r = p.run('cash-forecast-check.mjs', '--workpaper', '--by', 'treasury-analyst');
  assert.equal(r.code, 0, r.all);
  const paper = paperIn(r);
  assert.equal(p.core('workpaper-verify.mjs', paper).code, 0);
  assert.equal(p.core('claims-lint.mjs', paper).code, 0);
  const doc = p.json(paper);
  assert.deepEqual([doc.producedBy, doc.reservedAct, doc.computed[0].figure], ['treasury-analyst', null, '2677.73']);
  assert.deepEqual(doc.inputs.map((x) => x.path), [FORECAST, PLAN, 'bank/statement.csv']);
  fs.appendFileSync(p.file('bank/statement.csv'), '06/01/2027;Later;-1,00;5.386,50\n');
  assert.equal(p.core('workpaper-verify.mjs', paper).code, 1, 'a new bank export makes it old');
});

test('without --workpaper nothing is written, and a check that found something is never kept', () => {
  const p = forecast();
  assert.equal(p.run('cash-forecast-check.mjs').code, 0);
  assert.deepEqual(p.kept(), []);
  const doc = p.json(FORECAST);
  doc.weeks[4].opening = '1.00';
  fs.writeFileSync(p.file(FORECAST), JSON.stringify(doc));
  const r = p.run('cash-forecast-check.mjs', '--workpaper');
  assert.equal(r.code, 1);
  assert.match(r.out, /week 5/);
  assert.match(r.out, /No workpaper was written/);
  assert.deepEqual(p.kept(), []);
});

test('022.1: a week below zero makes questions for a professional, and two departments are told, or the wave does not close', () => {
  const p = forecast(BELOW);
  const doc = p.json(paperIn(p.run('cash-forecast-check.mjs', '--workpaper')));
  assert.deepEqual([doc.reservedAct, doc.professionalReview.required], ['insolvency-appointment', true]);
  assert.match(fs.readFileSync(p.file(doc.body), 'utf8'), /Questions for an insolvency professional/);
  const close = () => p.run('cash-forecast-check.mjs', '--wave', 'cash');
  assert.equal(close().code, 2, 'a wave that is not there was not looked at');
  const wave = p.file('.emberdoor/blackboard/cash');
  fs.mkdirSync(wave, { recursive: true });
  const gate = close();
  assert.equal(gate.code, 1, gate.all);
  assert.match(gate.out, /no signal tells emberdoor-deals/);
  const signals = JSON.parse(p.run('cash-forecast-check.mjs', '--signals').out);
  assert.deepEqual(signals.map((s) => s.suggestedOwner), ['emberdoor-deals', 'emberdoor-business:decision-steward']);
  const send = (list) => fs.writeFileSync(path.join(wave, 'treasury-analyst.signals.json'), JSON.stringify(list));
  send(signals.slice(1));
  assert.equal(close().code, 1, 'one of the two is not enough');
  send(signals.map(({ claim, ...s }) => s));
  assert.equal(close().code, 1, 'a signal that breaks its contract was not sent');
  send(signals);
  assert.equal(close().code, 0);
  fs.writeFileSync(path.join(wave, 'other.signals.json'), '{');
  assert.equal(close().code, 2);
  assert.equal(forecast().run('cash-forecast-check.mjs', '--signals').out.trim(), '[]', 'with no week below zero there is nobody to tell');
});

test('022.2: a workpaper that says who is insolvent is stopped by claims-lint, with the act', () => {
  const p = forecast(BELOW);
  const paper = paperIn(p.run('cash-forecast-check.mjs', '--workpaper'));
  fs.appendFileSync(p.file(p.json(paper).body), '\nThe company is insolvent.\n');
  const r = p.core('claims-lint.mjs', paper);
  assert.equal(r.code, 1);
  assert.match(r.out, /insolvency-appointment/);
});

test('021.3: the variance report comes from the ledger; with no budget there is none', () => {
  const p = project('january-books');
  const report = (...args) => p.run('reconcile-ledger-budget.mjs', '--on', '2026-03-15', ...args);
  assert.equal(report('--workpaper').code, 2, 'a report is about one month');
  const r = report('--period', '2026-01', '--workpaper');
  assert.equal(r.code, 0, r.all);
  const body = fs.readFileSync(p.file(p.json(paperIn(r)).body), 'utf8');
  assert.match(body, /\| Tools \| expense \| 200\.00 \| 220\.50 \| 20\.50 \|/);
  assert.match(body, /\| Total expense \| expense \| 1000\.00 \| 1020\.50 \| 20\.50 \|/);
  assert.equal(p.core('workpaper-verify.mjs', paperIn(r)).code, 0);
  fs.rmSync(p.file('.emberdoor/registers/budget-lines.json'));
  assert.equal(report('--period', '2026-01').code, 2);
});

const Q1 = ['--on', '2026-04-10', '--workpaper', '--from', '2026-01-01', '--to', '2026-03-31'];
test('042.2: the cost statement of a funded project is kept, and its three checks answer 0', () => {
  const p = project('funded-project-q1');
  for (const s of ['call-rules-check.mjs', 'timesheet-check.mjs', 'cost-statement-check.mjs']) { const r = p.run(s, '--on', '2026-04-10'); assert.equal(r.code, 0, `${s}: ${r.all}`); }
  assert.equal(p.run('cost-statement-check.mjs', ...Q1, '--users', 'authority').code, 1, 'a funder reads it, and nobody was named to review it');
  const r = p.run('cost-statement-check.mjs', ...Q1, '--by', 'grant-reporting-preparer');
  assert.equal(r.code, 0, r.all);
  const doc = p.json(paperIn(r));
  assert.equal(p.core('workpaper-verify.mjs', paperIn(r)).code, 0);
  assert.equal(doc.computed[0].figure, '420.50');
  const body = fs.readFileSync(p.file(doc.body), 'utf8');
  assert.doesNotMatch(body, /Ada|Bruno/, 'no person is named');
  assert.match(body, /\| EXAMPLE-2026 \| 13\.50 \|/);
  assert.ok(doc.inputs.some((x) => x.path === 'documents/hosting.txt'));
  assert.match(doc.limitations.join(), /1 cost is dated outside/);
});

test('costs of two calls are never added up: one statement for each', () => {
  const p = project('funded-project-q1');
  p.rows('grant-call-rules', (rows) => [...rows, { ...rows[0], id: 'other', call: 'OTHER-2026' }]);
  p.rows('grant-costs', (rows) => rows.map((c) => (c.id === 'hosting' ? { ...c, call: 'OTHER-2026' } : c)));
  assert.equal(p.run('cost-statement-check.mjs', '--on', '2026-04-10').code, 0, 'the check of the costs needs no choice');
  const both = p.run('cost-statement-check.mjs', ...Q1);
  assert.equal(both.code, 2, both.all);
  assert.match(both.all, /which call is the statement for\? The period has costs of OTHER-2026, EXAMPLE-2026/);
  assert.equal(p.run('cost-statement-check.mjs', ...Q1, '--call', 'NONE').code, 2);
  assert.deepEqual(p.kept(), []);
  for (const [call, total] of [['EXAMPLE-2026', '300.00'], ['OTHER-2026', '120.50']]) {
    const doc = p.json(paperIn(p.run('cost-statement-check.mjs', ...Q1, '--call', call)));
    assert.equal(doc.computed[0].figure, total);
    assert.match(fs.readFileSync(p.file(doc.body), 'utf8'), new RegExp(`^# Costs to claim from ${call},`, 'm'));
  }
});

test('042.2: the files behind the statement go into one folder, each with its fingerprint', () => {
  const p = project('funded-project-q1');
  assert.equal(p.run('cost-statement-check.mjs', ...Q1, '--engagement', 'example-2026').code, 0);
  const r = p.core('evidence-pack.mjs', '--engagement', 'example-2026', '--out', 'pack-q1');
  assert.equal(r.code, 0, r.all);
  const index = fs.readFileSync(p.file('pack-q1/index.json'), 'utf8');
  for (const name of ['documents/hosting.txt', 'documents/licence.txt', 'grant-timesheets.json']) assert.ok(index.includes(name), name);
  assert.equal(p.core('evidence-pack.mjs', '--verify', 'pack-q1').code, 0);
});

test('042.2: hours over the limit stop the statement, and a period nobody gave is asked', () => {
  const p = project('funded-project-q1');
  assert.equal(p.run('cost-statement-check.mjs', '--on', '2026-04-10', '--workpaper').code, 2);
  assert.equal(p.run('cost-statement-check.mjs', '--on', '2026-07-10', '--workpaper', '--from', '2026-05-01', '--to', '2026-06-30').code, 2);
  p.rows('grant-timesheets', (rows) => rows.map((r, i) => (i ? r : { ...r, hours: '9' })));
  assert.equal(p.run('cost-statement-check.mjs', ...Q1).code, 1);
  assert.deepEqual(p.kept(), []);
});

test('042.3: the screening of a call passes claims-lint and dated-values-check, and has no overall answer', () => {
  const p = project('funded-project-q1');
  const r = p.run('screen-call.mjs', '--on', '2026-04-10', '--workpaper', '--by', 'funding-analyst');
  assert.equal(r.code, 0, r.all);
  assert.match(r.out, /ask: Does a partner outside the Union count\?/);
  const paper = paperIn(r);
  for (const [s, ...more] of [['workpaper-verify.mjs'], ['claims-lint.mjs'], ['dated-values-check.mjs', '--on', '2026-04-10']]) { const c = p.core(s, paper, ...more); assert.equal(c.code, 0, `${s}: ${c.all}`); }
  const doc = p.json(paper);
  const body = fs.readFileSync(p.file(doc.body), 'utf8');
  assert.match(body, /"The applicant employs fewer than 250 people\." \[src:call-size\]/);
  assert.doesNotMatch(body, /eligible|\d of \d/i);
  assert.equal(doc.sources[0].expires, '2026-12-31');
});

test('042.3: a condition passed over, a ruling in the place of a fact, and a source past its day are findings', () => {
  const screen = (change, id = 'grant-screening', on = '2026-04-10') => { const p = project('funded-project-q1'); if (change) p.rows(id, change); return p.run('screen-call.mjs', '--on', on); };
  assert.match(screen((rows) => rows.slice(1)).out, /no-answer/);
  assert.match(screen((rows) => rows.map((x) => (x.answer === 'met' ? { ...x, fact: 'The project is eligible.' } : x))).out, /ruling-not-a-fact/);
  assert.equal(screen(null, null, '2027-01-02').code, 1, 'the call has to be read again');
  assert.equal(screen((rows) => rows.filter((x) => x.kind !== 'condition'), 'grant-call-rules').code, 2);
});
