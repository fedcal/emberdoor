/** M119: the records of the strategy, transformation and organisation department, each rule with a row that breaks it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { description, project } from './helpers.mjs';

const example = (id) => description(id).example;
const CASE = example('strategy-cases');
const OPTIONS = example('strategy-options');
const BUSINESS = { strategyMinOptions: 2, scenariosMax: 3, portfolioHours: 10, healthMaxExportAgeDays: 14 };
const rules = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
const look = (id, rows, { others = {}, config = BUSINESS, on = '2026-12-31', files = { 'plans/support.json': '{}' } } = {}) => project({ rows: { 'strategy-cases': CASE, 'strategy-options': OPTIONS, assumptions: example('assumptions'), ...others, [id]: rows }, config: { business: config }, files }).check(id, on);
const change = (rows, i, patch) => rows.map((r, n) => (n === i ? { ...r, ...patch } : r));
const breaks = (id, i, patch, rule, more) => assert.ok(rules(look(id, change(example(id), i, patch), more)).includes(rule), `${id}: ${rule}`);

test('each example keeps its own rules, and a register nobody wrote is 2', () => {
  for (const id of ['issue-tree', 'market-entries', 'scenarios', 'idea-funnel', 'portfolio', 'programme-checks', 'decision-rights', 'combination-items']) {
    const r = look(id, example(id));
    assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []], id);
    assert.equal(project({ config: { business: BUSINESS } }).check(id).code, 2, id);
  }
});

test('REQ-CONS-STRAT-010, -021: fewer options than configured, or no named owner, exits 1', () => {
  assert.deepEqual(rules(look('strategy-options', OPTIONS, { config: { strategyMinOptions: 4 } })), ['too-few-options']);
  assert.equal(look('strategy-cases', change(CASE, 0, { decisionOwner: 'strategy-analyst' })).code, 1);
});

test('REQ-CONS-STRAT-022: the issue tree carries hypotheses, and evidence for the settled ones', () => {
  const tree = example('issue-tree');
  breaks('issue-tree', 1, { state: 'confirmed' }, 'settled-without-evidence');
  breaks('issue-tree', 1, { hypothesis: undefined }, 'end-not-testable');
  assert.deepEqual(rules(look('issue-tree', tree.slice(0, 2))), ['single-child']);
  assert.ok(rules(look('issue-tree', change(tree, 1, { kind: 'split' }))).includes('split-without-parts'));
  assert.ok(rules(look('issue-tree', change(tree, 2, { parent: undefined }))).includes('two-roots'));
});

test('REQ-CONS-STRAT-023 to -026: market, scenarios, funnel, portfolio', () => {
  breaks('market-entries', 0, { verdict: 'go' }, 'go-before-the-rules');
  breaks('market-entries', 0, { reviewOn: undefined }, 'deferred-for-ever');
  assert.deepEqual(rules(look('scenarios', example('scenarios').slice(0, 1))), ['single-scenario']);
  assert.equal(look('scenarios', change(example('scenarios'), 0, { indicator: undefined })).code, 1);
  assert.deepEqual(rules(look('scenarios', example('scenarios'), { config: { ...BUSINESS, scenariosMax: 1 } })), ['too-many-scenarios']);
  assert.equal(look('scenarios', example('scenarios'), { config: {} }).code, 2);
  breaks('idea-funnel', 0, { stopIf: undefined }, 'test-without-a-stop');
  breaks('idea-funnel', 0, { stage: 'build' }, 'built-without-test');
  breaks('idea-funnel', 0, { stopOn: '2026-12-30' }, 'stop-date-passed');
  breaks('portfolio', 0, { hoursPerWeek: 10.5 }, 'overcommitted');
  assert.equal(look('portfolio', change(example('portfolio'), 0, { hoursPerWeek: 10 })).code, 0, 'exactly the hours you have');
  breaks('portfolio', 0, { metric: undefined }, 'invest-without-measure');
});

test('REQ-CONS-STRAT-028: the report says complete and the command failed, or the export is old', () => {
  breaks('programme-checks', 0, { exitCode: 1 }, 'complete-and-failing');
  for (const reported of ['in-progress', 'not-started', 'not-mentioned']) breaks('programme-checks', 0, { exitCode: 1, reported }, 'gate-failing');
  breaks('programme-checks', 0, { exportOn: '2026-12-01' }, 'stale-export');
  assert.equal(look('programme-checks', example('programme-checks'), { config: {} }).code, 2);
});

const wave = (id, gate) => ({ id, tasks: [{ id: `${id}-t`, description: 'Work', agent: 'emberdoor-dev:spring-engineer' }], gate });
const HEALTH = { schema: 'plan.v1', producedBy: 'roadmap-planner', goal: 'Answer sooner', waves: [wave('M1', { commands: ['npm test', 'npm run lint'] }), wave('M2', { check: 'npm run test:e2e' })] };
const CHECKS = [['M1', 'npm test'], ['M1', 'npm run lint'], ['M2', 'npm run test:e2e']].map(([milestone, command], i) => ({ ...example('programme-checks')[0], id: `h${i}`, plan: 'plans/p.json', milestone, command }));
const health = (rows, { plan = HEALTH, argv = [] } = {}) => project({ rows: rows ? { 'programme-checks': rows } : {}, files: { 'plans/p.json': JSON.stringify(plan) }, config: { business: BUSINESS } }).script('programme-health.mjs', '--on', '2026-12-31', ...argv);

test('REQ-CONS-STRAT-028: every gate of the plan has a row, and a failed one never exits 0', () => {
  assert.deepEqual([health(CHECKS).code, health(CHECKS).findings, health(CHECKS).unmeasured], [0, [], []]);
  assert.deepEqual(rules(health(change(CHECKS, 1, { exitCode: 1, reported: 'in-progress' }))), ['programme-checks/gate-failing']);
  assert.deepEqual(rules(health(change(CHECKS, 1, { exitCode: 1 }))), ['programme-checks/complete-and-failing']);
  assert.deepEqual(rules(health(CHECKS.slice(0, 2))), ['gate-not-checked'], 'a milestone nobody typed');
  assert.deepEqual(rules(health(change(CHECKS, 2, { milestone: 'M9' }))), ['gate-not-checked', 'orphan-check']);
  assert.deepEqual(rules(health(change(CHECKS, 2, { command: 'true' }))), ['another-command', 'gate-not-checked']);
  assert.deepEqual(rules(health(CHECKS, { plan: { ...HEALTH, waves: [...HEALTH.waves, wave('M3', { acceptance: ['REQ-0001'] })] } })), ['no-verifiable-gate']);
  assert.equal(health(CHECKS, { plan: { waves: [] } }).code, 2);
  assert.equal(health(null, { argv: ['--plan', 'plans/p.json'] }).code, 2, 'no register');
  assert.equal(health([]).code, 2);
});

test('REQ-CONS-STRAT-028: the verdict of the review is given: no gate blocks, and a finding blocks beside something not measured', () => {
  const none = { ...HEALTH, waves: [wave('M1', { acceptance: ['REQ-0001'] })] };
  const bare = health(null, { plan: none, argv: ['--plan', 'plans/p.json'] });
  assert.deepEqual([bare.code, rules(bare), bare.unmeasured, bare.verdict], [1, ['no-verifiable-gate'], [], 'block'], 'nobody had a command to record');
  const unset = project({ rows: { 'programme-checks': change(CHECKS, 1, { exitCode: 1 }) }, files: { 'plans/p.json': JSON.stringify(HEALTH) } }).script('programme-health.mjs', '--on', '2026-12-31');
  assert.deepEqual([unset.code, unset.verdict], [2, 'block'], 'the age of the export is not set, and the gate failed all the same');
  assert.equal(health(CHECKS).verdict, 'pass');
  assert.equal(health(null, { argv: ['--plan', 'plans/p.json'] }).verdict, 'block', 'no command was run');
  assert.equal(health(null, { argv: ['--plan', 'plans/none.json'] }).verdict, null);
  const quiet = project({ rows: { 'programme-checks': CHECKS }, files: { 'plans/p.json': JSON.stringify(HEALTH) } }).script('programme-health.mjs', '--on', '2026-12-31');
  assert.deepEqual([quiet.code, quiet.findings, quiet.verdict], [2, [], null], 'nothing found and something not measured is no verdict');
});

const PLAN_FILE = { 'plans/p.json': JSON.stringify(HEALTH) };
const recorder = (options = {}) => {
  const p = project({ config: { business: BUSINESS }, ...options, files: { ...PLAN_FILE, ...options.files } });
  const file = path.join(p.root, '.emberdoor', 'registers', 'programme-checks.json');
  return { ...p, rows: () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).rows : null), run: (...a) => p.script('programme-record.mjs', '--plan', 'plans/p.json', '--on', '2026-12-31', ...a) };
};
const RAN = ['--wave', 'M1', '--by', 'programme-assurer', '--export-on', '2026-12-30'];

test('programme-record writes one row for a command of the plan, then what the report says, and the health check reads them', () => {
  const p = recorder();
  for (const [w, c, exit] of [['M1', 'npm test', '0'], ['M1', 'npm run lint', '1'], ['M2', 'npm run test:e2e', '0']]) assert.equal(p.run(...RAN, '--wave', w, '--command', c, '--exit', exit).code, 0, c);
  assert.deepEqual(p.rows().map((r) => [r.milestone, r.command, r.exitCode, r.ranOn, r.reported]), [['M1', 'npm test', 0, '2026-12-31', undefined], ['M1', 'npm run lint', 1, '2026-12-31', undefined], ['M2', 'npm run test:e2e', 0, '2026-12-31', undefined]]);
  assert.equal(new Set(p.rows().map((r) => r.id)).size, 3);
  assert.equal(p.run('--wave', 'M1', '--reported', 'complete').code, 0);
  assert.equal(p.run('--wave', 'M2', '--reported', 'in-progress').code, 0);
  const r = p.script('programme-health.mjs', '--on', '2026-12-31');
  assert.deepEqual([r.code, rules(r), r.verdict], [1, ['programme-checks/complete-and-failing'], 'block']);
  const again = p.run(...RAN, '--command', 'npm run lint', '--exit', '0');
  assert.match(again.facts.join(), /was 1/, 'a new answer over an old one is said');
  assert.deepEqual(p.rows().map((x) => x.exitCode), [0, 0, 0]);
  assert.equal(p.rows()[1].reported, undefined, 'a new answer is compared with the report again');
});

test('programme-record writes nothing when the row would not be true or cannot be kept', () => {
  const p = recorder();
  const ran = (...a) => p.run(...RAN, ...a);
  for (const [why, r] of [
    ['not a command of the gate', ran('--command', 'true', '--exit', '0')], ['no such wave', ran('--wave', 'M9', '--command', 'npm test', '--exit', '0')],
    ['no exit code', ran('--command', 'npm test')], ['not a code', ran('--command', 'npm test', '--exit', 'ok')], ['a day to come', ran('--command', 'npm test', '--exit', '0', '--export-on', '2027-01-02')],
    ['not a day', ran('--command', 'npm test', '--exit', '0', '--export-on', 'yesterday')], ['no such answer', p.run('--wave', 'M1', '--reported', 'fine')], ['no row to compare', p.run('--wave', 'M1', '--reported', 'complete')],
    ['the report with the run', ran('--command', 'npm test', '--exit', '0', '--reported', 'complete')],
  ]) assert.equal(r.code, 2, why);
  assert.equal(p.rows(), null);
  assert.equal(recorder({ files: { 'plans/p.json': '{}' } }).run(...RAN, '--command', 'npm test', '--exit', '0').code, 2, 'not a plan');
  const csv = recorder({ files: { '.emberdoor/registers/programme-checks.csv': 'id,plan\nh1,plans/p.json\n' } });
  assert.equal(csv.run(...RAN, '--command', 'npm test', '--exit', '0').code, 2, 'a CSV is not rewritten');
  const broken = recorder({ files: { '.emberdoor/registers/programme-checks.json': '{ "rows": [' } });
  assert.equal(broken.run(...RAN, '--command', 'npm test', '--exit', '0').code, 2);
  assert.equal(fs.readFileSync(path.join(broken.root, '.emberdoor', 'registers', 'programme-checks.json'), 'utf8'), '{ "rows": [', 'the old file is whole');
});

test('REQ-CONS-STRAT-039: no group forgotten, and nobody who leaves keeps access on day one', () => {
  const items = example('combination-items');
  for (const [i, { group }] of items.entries()) assert.ok(rules(look('combination-items', items.filter((_, n) => n !== i))).includes(`no-${group}`), group);
  breaks('combination-items', 2, { evidence: undefined }, 'licences-unchecked');
  const leaving = change(items, 1, { losesAccess: true }).map((r) => ({ ...r, dayOne: '2027-02-01' }));
  const on = (day) => rules(look('combination-items', leaving, { on: day }));
  assert.deepEqual(on('2027-01-31'), []);
  assert.deepEqual(on('2027-02-01'), ['access-not-revoked-today']);
  assert.deepEqual(on('2027-02-02'), ['access-not-revoked']);
});

test('combination-lint warns before day one and finds on the day', () => {
  const rows = change(example('combination-items'), 1, { losesAccess: true }).map((r) => ({ ...r, dayOne: '2027-02-01' }));
  const run = (day, r = rows) => project({ rows: r ? { 'combination-items': r } : {} }).script('combination-lint.mjs', '--on', day);
  const before = run('2027-01-31');
  assert.equal(before.code, 0);
  assert.ok(before.facts.some((x) => x.startsWith('WARNING  c2')));
  assert.deepEqual(rules(run('2027-02-01')), ['combination-items/access-not-revoked-today']);
  assert.equal(run('2027-02-01', null).code, 2);
});

test('REQ-CONS-STRAT-033: totals of work and waiting, with measured and estimated apart', () => {
  const run = (runbookAbove, patch = {}) => project({ rows: { processes: [{ ...example('processes')[0], frequencyPerMonth: 4, runbook: undefined, ...patch }], 'process-steps': example('process-steps').filter((s) => s.process === example('processes')[0].id) }, config: { business: { processRunbookAbove: runbookAbove } } }).script('process-lint.mjs', '--on', '2026-12-31');
  const ok = run(4);
  assert.deepEqual([ok.code, ok.findings], [0, []], 'exactly the frequency allowed');
  assert.match(ok.facts.join('\n'), /work: \d+ min measured, \d+ min estimated[\s\S]*waiting: \d+ min measured/);
  assert.deepEqual(rules(run(3)), ['processes/no-runbook']);
  assert.equal(run(undefined).code, 2);
});

const KR = example('key-results')[0];
const PLAN = { schema: 'plan.v1', producedBy: 'roadmap-planner', goal: 'Answer sooner', waves: [{ id: 'wave-1', tasks: [{ id: 't1', description: 'Shared inbox', agent: 'emberdoor-dev:spring-engineer' }], gate: { acceptance: ['REQ-0001'] } }] };
function benefits({ kr = {}, row = {}, on = '2026-12-31', plan = PLAN, rows } = {}) {
  const p = project({ rows: { objectives: example('objectives'), 'key-results': [{ ...KR, ...kr }], ...(rows === null ? {} : { benefits: [{ ...example('benefits')[0], measureOn: '2027-04-10', ...row }] }) }, files: { 'plans/support.json': JSON.stringify(plan) } });
  return p.script('benefits-lint.mjs', '--on', on);
}

test('REQ-CONS-STRAT-027: the state of a benefit is computed from the key result, after its day', () => {
  const state = (r) => /^b1 {2}(\S+)/.exec(r.facts.find((f) => f.startsWith('b1')))[1];
  const early = benefits();
  assert.deepEqual([early.code, early.findings, early.unmeasured], [0, [], []]);
  assert.equal(state(early), 'not-due');
  assert.deepEqual([state(benefits({ on: '2027-04-10' })), benefits({ on: '2027-04-10' }).code], ['due', 0]);
  assert.deepEqual(rules(benefits({ on: '2027-04-11' })), ['unmeasured']);
  assert.equal(state(benefits({ on: '2027-04-12', kr: { actual: 20, measuredOn: '2027-04-11' } })), 'met');
  assert.deepEqual(rules(benefits({ on: '2027-04-12', kr: { actual: 40, measuredOn: '2027-04-11' } })), ['missed']);
  assert.deepEqual(rules(benefits({ on: '2027-04-12', kr: { actual: 20, measuredOn: '2027-01-02' } })), ['unmeasured'], 'measured before delivery');
  assert.deepEqual(rules(benefits({ row: { initiative: 'wave-9' } })), ['orphan-benefit']);
  assert.equal(benefits({ row: { state: 'met' } }).code, 1, 'a typed state is refused');
  assert.equal(benefits({ kr: { baseline: undefined } }).code, 1);
  assert.equal(benefits({ rows: null }).code, 2);
  assert.equal(benefits({ plan: { a: 1 } }).code, 2);
});

const adr = (lines) => `# 0003. Price\n\n- **Status:** accepted\n- **decisionType:** price\n${lines}`;
const rights = (text, rows = example('decision-rights')) => project({ rows: { ...(rows && { 'decision-rights': rows }) }, files: { 'docs/adr/0003-price.md': text } }).script('decision-rights-lint.mjs');

test('REQ-CONS-STRAT-030: one accountable person, and no agent decides in their place', () => {
  assert.equal(rights(adr('- **Deciders:** Ada Example\n')).code, 0);
  assert.equal(rights(adr('- **Deciders:** Grace Example\n')).code, 0, 'the deputy');
  assert.deepEqual(rules(rights(adr('producedBy: strategy-analyst\n'))), ['agent-decided']);
  assert.deepEqual(rules(rights(adr('- **Deciders:** strategy-analyst\n'))), ['agent-decided']);
  assert.deepEqual(rules(rights(adr('- **Deciders:** Joan Other\n'))), ['somebody-else-decided']);
  assert.deepEqual(rules(rights(adr('').replace('price\n', 'hiring\n'))), ['type-not-listed']);
  const [one] = example('decision-rights');
  assert.deepEqual(rules(rights(adr('- **Deciders:** Ada Example\n'), [one, { ...one, id: 'd2', accountable: 'Joan Other', deputy: undefined }])), ['decision-rights/accountable-not-one']);
  assert.ok(rights(adr('- **Deciders:** Ada Example\n'), [{ ...one, deputy: undefined }]).facts.some((f) => /nobody decides when/.test(f)));
  assert.equal(rights(adr(''), null).code, 2);
});

test('M33: the review day of a process is named by review-due, and so are the days of the department', () => {
  const late = (id, field) => example(id).slice(0, 1).map((r) => ({ ...r, [field]: '2026-12-01' }));
  const p = project({ rows: { processes: late('processes', 'reviewBy'), portfolio: late('portfolio', 'reviewOn'), 'market-entries': late('market-entries', 'reviewOn') }, config: { business: { ...BUSINESS, processRunbookAbove: 50 } } });
  const r = p.script('review-due.mjs', '--on', '2026-12-31');
  assert.equal(r.code, 1);
  for (const id of [example('processes')[0].id, 'p1', 'market-austria']) assert.ok(JSON.stringify(r).includes(id), id);
});

test('M119: each skill of the department tells to check the registers it writes', () => {
  const root = path.join(import.meta.dirname, '..');
  const skills = {
    'frame-strategy': ['register check strategy-cases', 'register check strategy-options', 'register check strategy-scores'],
    'review-portfolio': ['register check portfolio', 'register check idea-funnel'],
    'plan-combination': ['register show combination-items', 'combination-lint.mjs'],
  };
  for (const [skill, commands] of Object.entries(skills)) {
    const text = fs.readFileSync(path.join(root, 'skills', skill, 'SKILL.md'), 'utf8');
    for (const command of commands) assert.ok(text.includes(command), `${skill}: ${command}`);
  }
});
