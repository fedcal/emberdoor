/** Each gate between two waves is something that ran (ROADMAP M111, REQ-CONS-ORG-017). */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { computedKeys, evaluateGate, gateKeys, gateRules, projectGates } from '../lib/playbook-gates.mjs';
import { agentsHere } from '../lib/engagement-intake.mjs';
import { CORE, cashProject, cleanUp, crossBorderProject, put, temp, uncoveredPaper } from './helpers/decision-project.mjs';

after(cleanUp);
const FINDING = { schema: 'finding.v1', producedBy: 'appsec-reviewer', id: 'F-1', severity: 'high', category: 'auth', failureScenario: 'Anybody can log in.', verdict: 'confirmed' };
const REVIEW = { schema: 'review.v1', producedBy: 'appsec-reviewer', target: 'src', dimension: 'security', verdict: 'pass', findings: [], summary: 'Read it.' };
const SIGNAL = { schema: 'signal.v1', producedBy: 'x.signals', id: 's1' };
const at = (n) => new Date(Date.now() - (100 - n) * 1000);
let step = 0;

/** A project whose wave `w` holds these artifacts, each written after the one before and seen by a hook unless `unseen`. */
function wave(docs, { unseen = false } = {}) {
  const root = temp('gate-');
  fs.mkdirSync(path.join(root, '.emberdoor'));
  docs.forEach((doc, i) => {
    const file = put(root, `.emberdoor/blackboard/w/a${i}.json`, doc);
    fs.utimesSync(file, at(step += 1), at(step));
    if (unseen) return;
    fs.mkdirSync(path.join(root, '.emberdoor/metrics'), { recursive: true });
    fs.appendFileSync(path.join(root, '.emberdoor/metrics/events.jsonl'), `${JSON.stringify({ kind: 'artifact_written', file: `w/a${i}.json`, observed: doc.producedBy.replace(/\.review$/, ''), sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') })}\n`);
  });
  return root;
}
/** A repository with one receipt of a test run that ended with `exitCode`. */
function tested(exitCode, { otherCommit = false } = {}) {
  const root = wave([]);
  const git = (...a) => String(execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: root, stdio: 'pipe' })).trim();
  git('init', '-q');
  put(root, 'a.txt', '1');
  git('add', 'a.txt');
  git('commit', '-q', '-m', 'x');
  const commit = otherCommit ? 'a'.repeat(40) : git('rev-parse', 'HEAD');
  const command = { command: 'npm test', kind: 'test', exitCode, startedAfterLastEdit: true };
  put(root, '.emberdoor/scratch/receipts/s1/turn.json', { schema: 'receipt.v1', createdAt: '2026-12-31T10:00:00.000Z', state: exitCode === 0 ? 'verified' : 'not-verified', reason: null, claim: { requires: ['test'] }, git: { commit }, commands: [command], limitations: exitCode === 0 ? [] : ['a test fails'], acceptedBy: null });
  return root;
}
const signed = (by) => ({ ...REVIEW, producedBy: `${by}.review` });
/** A forecast with a week below zero, and a wave that holds the first `sent` of the notices its check asks for. */
function cash(sent) {
  const { root, signals } = cashProject(wave([REVIEW]), { below: true });
  put(root, '.emberdoor/blackboard/w/treasury-analyst.signals.json', signals.slice(0, sent));
  return root;
}
function newCountry(told) {
  const { root, signals } = crossBorderProject(wave([REVIEW]));
  if (told) put(root, '.emberdoor/blackboard/w/tax-position-analyst.signals.json', signals);
  return root;
}
/** A paper of the tax analyst about a country without a pack; `yes` is the answer of the person. */
async function uncovered(yes) {
  const root = newCountry(true);
  const artifacts = await uncoveredPaper(root, { yes });
  put(root, '.emberdoor/blackboard/w/tax-position-analyst.json', { schema: 'handoff.v2', producedBy: 'tax-position-analyst', to: ['user'], wave: 'w', status: 'complete', artifacts, summary: 'The paper is there.' });
  return root;
}
/** For each key: a wave that passes and one that fails. */
const CASES = {
  all_artifacts_valid: [() => wave([REVIEW]), () => wave([{ schema: 'review.v1', producedBy: 'x' }])],
  every_signal_has_a_disposition: [() => wave([{ ...SIGNAL, disposition: { outcome: 'discarded' } }]), () => wave([SIGNAL])],
  requirements_have_acceptance_criteria: [() => wave([{ schema: 'requirement.v1', producedBy: 'x', id: 'R-1', acceptanceCriteria: ['a'] }]), () => wave([{ schema: 'requirement.v1', producedBy: 'x', id: 'R-1', acceptanceCriteria: [] }])],
  every_finding_has_a_failure_scenario: [() => wave([FINDING]), () => wave([{ ...FINDING, failureScenario: '' }])],
  no_critical_or_high_findings_open: [() => wave([FINDING, REVIEW]), () => wave([FINDING])],
  only_unrefuted_findings_advance: [() => wave([FINDING, { ...FINDING, id: 'F-2', verdict: 'refuted' }]), () => wave([{ ...FINDING, verdict: undefined }])],
  project_test_command_passes: [() => tested(0), () => tested(1)],
  every_threat_has_a_mitigation_and_a_test: [() => wave([signed('security-architect')]), () => wave([signed('spring-engineer')])],
  tests_written_before_implementation: [() => wave([signed('test-strategist')]), () => wave([signed('spring-engineer')])],
  no_stubbed_acceptance_criteria: [() => wave([signed('test-strategist')]), () => wave([{ ...signed('test-strategist'), verdict: 'block' }])],
  acceptance_criteria_verified_end_to_end: [() => wave([signed('e2e-engineer')]), () => wave([{ ...signed('e2e-engineer'), verdict: 'block' }])],
  a_professional_will_read_uncovered_papers: [() => uncovered(true), () => uncovered(false)],
  legal_knows_every_new_country: [() => newCountry(true), () => newCountry(false)],
  cash_forecast_adds_up_and_is_passed_on: [() => cash(2), () => cash(1)],
  scope_is_bounded: [() => wave([signed('context-broker')]), () => wave([REVIEW])],
};
const evaluate = (root, key) => evaluateGate(root, { [key]: true }, 'w')[0];

test('every key of every playbook is registered, and each one has a wave that passes and one that fails', async () => {
  const plugins = path.join(CORE, '..');
  const books = fs.readdirSync(plugins).map((p) => path.join(plugins, p, 'playbooks')).filter((d) => fs.existsSync(d)).flatMap((d) => fs.readdirSync(d).map((f) => path.join(d, f)));
  const used = new Set(books.flatMap((f) => gateKeys(fs.readFileSync(f, 'utf8'))));
  assert.deepEqual([...used].filter((k) => !Object.hasOwn(gateRules(), k)), []);
  assert.ok(used.size >= 11);
  assert.deepEqual(Object.keys(CASES).sort(), Object.keys(gateRules()).sort());
  assert.deepEqual(computedKeys().sort(), Object.entries(gateRules()).filter(([, g]) => g.kind === 'computed').map(([k]) => k).sort());
  const agents = new Set(agentsHere().map((a) => `${a.plugin}:${a.name}`));
  for (const { by } of Object.values(gateRules()).filter((g) => g.by)) assert.ok(agents.has(by), by);
  for (const [key, [good, bad]] of Object.entries(CASES)) {
    const [yes, no] = [evaluate(await good(), key), evaluate(await bad(), key)];
    assert.deepEqual([key, yes.state, no.state], [key, 'pass', 'fail'], `${yes.why} | ${no.why}`);
  }
});

test('a key that a script of a plugin answers: its own words, and not measured when it cannot run', () => {
  const key = 'cash_forecast_adds_up_and_is_passed_on';
  assert.match(evaluate(cash(1), key).why, /no signal tells emberdoor-business:decision-steward/);
  assert.equal(evaluate(cashProject(wave([REVIEW])).root, key).state, 'pass', 'with no week below zero there is nobody to tell');
  const none = cashProject(wave([REVIEW])).root;
  fs.rmSync(path.join(none, '.emberdoor/economics/cash-forecast.json'));
  assert.deepEqual([evaluate(none, key).state, /cash-forecast\.json/.test(evaluate(none, key).why)], ['could-not-measure', true], 'no forecast was made');
  const off = cash(2);
  put(off, '.claude/settings.json', { enabledPlugins: { 'emberdoor-economics@emberdoor': false } });
  assert.deepEqual(evaluate(off, key), { key, state: 'could-not-measure', why: 'the plugin emberdoor-economics is not enabled here, and its cash-forecast-check.mjs answers this key' });
  for (const g of Object.values(gateRules()).filter((x) => x.kind === 'script')) assert.ok(fs.existsSync(path.join(CORE, '..', g.plugin, 'scripts', g.script)), g.script);
  put(off, '.emberdoor/gates.json', { gates: { mine: { kind: 'script', plugin: 'emberdoor-economics', script: 'cash-forecast.mjs', says: 'x' } } });
  assert.equal(projectGates(off).problems.length, 1, 'a project cannot name a script to run');
});

test('a plugin that is off holds no wave: one note for each plan names its registers, and a plan that names the key is told it is not measured', () => {
  const root = newCountry(false);
  put(root, '.emberdoor/registers/tax-positions.json', { register: 'tax-positions', rows: [] });
  const run = (goal, gate = { all_artifacts_valid: true }) => {
    const plan = { schema: 'plan.v1', producedBy: 'x', goal, waves: [{ id: 'w', gate, tasks: [{ id: 't', agent: 'a', description: 'Written for the test.' }] }] };
    const r = spawnSync(process.execPath, [path.join(CORE, 'scripts/playbook-gate.mjs'), put(root, 'plan.json', plan), 'w'], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  assert.equal(run('on').code, 1, 'while it is on, the new country holds the wave');
  put(root, '.claude/settings.json', { enabledPlugins: { 'emberdoor-tax@emberdoor': false } });
  const first = run('one');
  assert.equal(first.code, 0, first.out);
  assert.deepEqual(first.out.match(/^note .*$/gm), ['note  the project keeps the registers cross-border-facts, tax-positions, and emberdoor-tax is not enabled here: they were not checked, and no wave waits for them']);
  assert.doesNotMatch(first.out, /could-not-measure/);
  const again = run('one');
  assert.deepEqual([again.code, /note/.test(again.out)], [0, false], again.out);
  assert.match(run('another plan').out, /^note /m);
  assert.equal(run('named', { all_artifacts_valid: true, legal_knows_every_new_country: true }).code, 2);
  assert.equal(run('named off', { all_artifacts_valid: true, legal_knows_every_new_country: false }).code, 0);
});

test('no evidence is not a pass: an empty wave, no receipt, a receipt of another commit, a file that is not JSON', () => {
  for (const key of Object.keys(gateRules())) assert.equal(evaluate(wave([]), key).state, 'could-not-measure', key);
  assert.equal(evaluate(tested(0, { otherCommit: true }), 'project_test_command_passes').state, 'could-not-measure');
  const broken = wave([REVIEW]);
  put(broken, '.emberdoor/blackboard/w/b.json', '{');
  assert.equal(evaluate(broken, 'all_artifacts_valid').state, 'could-not-measure');
  assert.equal(evaluate(wave([REVIEW]), 'looks_good').state, 'question');
  assert.equal(evaluate(wave([signed('e2e-engineer')], { unseen: true }), 'acceptance_criteria_verified_end_to_end').state, 'could-not-measure', 'nobody saw who signed');
  assert.equal(evaluate(wave([FINDING, REVIEW], { unseen: true }), 'no_critical_or_high_findings_open').state, 'could-not-measure', 'nobody saw who wrote the pass');
  assert.match(evaluate(wave([FINDING, REVIEW], { unseen: true }), 'no_critical_or_high_findings_open').why, /no hook saw/);
  const other = { ...FINDING, id: 'F-9', producedBy: 'emberdoor-ops:cloud-architect' };
  assert.equal(evaluate(wave([FINDING, REVIEW, other], { unseen: true }), 'no_critical_or_high_findings_open').state, 'fail', 'one that nobody passed is open all the same');
});

test('a project adds a key that an agent answers, and cannot say what one of ours means', () => {
  const root = wave([signed('context-broker')]);
  put(root, '.emberdoor/gates.json', { gates: { looks_right: { kind: 'attested', by: 'emberdoor-core:context-broker', says: 'it looks right' } } });
  assert.equal(evaluate(root, 'looks_right').state, 'pass');
  put(root, '.emberdoor/gates.json', { gates: { all_artifacts_valid: { kind: 'attested', by: 'a:b', says: 'x' }, other: { kind: 'computed' } } });
  assert.equal(projectGates(root).problems.length, 2);
  assert.equal(evaluate(root, 'scope_is_bounded').state, 'could-not-measure');
});

test('the script answers 0, 1 or 2, leaves a check result for each key, and an unregistered key stops the validator', () => {
  const plan = { schema: 'plan.v1', producedBy: 'x', goal: 'g', waves: [{ id: 'w', gate: { all_artifacts_valid: true }, tasks: [{ id: 't', agent: 'a', description: 'd' }] }, { id: 'none', gate: {}, tasks: [{ id: 't', agent: 'a', description: 'd' }] }] };
  const run = (root, name) => spawnSync(process.execPath, [path.join(CORE, 'scripts/playbook-gate.mjs'), put(root, 'plan.json', plan), name], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
  const good = wave([REVIEW]);
  assert.equal(run(good, 'w').status, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(good, '.emberdoor/blackboard/checks/emberdoor-core.gate-w-all-artifacts-valid.json'), 'utf8')).status, 'pass');
  assert.equal(run(wave([{ schema: 'review.v1', producedBy: 'x' }]), 'w').status, 1);
  assert.equal(run(wave([]), 'w').status, 2);
  assert.equal(run(good, 'none').status, 2);
  assert.equal(run(good, 'other').status, 2);
  assert.deepEqual(gateKeys('waves:\n  - id: a\n    gate:\n      looks_good: true\n      # no\n      other: true\n    next: x\n'), ['looks_good', 'other']);
});
