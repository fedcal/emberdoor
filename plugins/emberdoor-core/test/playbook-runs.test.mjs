/**
 * Each playbook that ships is run from its first wave to its last, with valid artifacts of the agents it names and of
 * nobody else (ROADMAP M111, REQ-CONS-ORG-017). A gate that its own wave cannot pass is a gate nobody can obey.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { artifactProblems } from '../lib/contract-rules.mjs';
import { agentsHere } from '../lib/engagement-intake.mjs';
import { loadSchema } from '../lib/emberdoor.mjs';
import { gateRules, playbookWaves, unsignedKeys } from '../lib/playbook-gates.mjs';
import { CORE, cashProject, cleanUp, crossBorderProject, put, temp, uncoveredPaper } from './helpers/decision-project.mjs';

after(cleanUp);
const PLUGINS = path.join(CORE, '..');
const BOOKS = fs.readdirSync(PLUGINS).map((p) => path.join(PLUGINS, p, 'playbooks')).filter((d) => fs.existsSync(d)).flatMap((d) => fs.readdirSync(d).map((f) => path.join(d, f)));
const TEXT = 'Written for the test.';
const DOCS = {
  'handoff.v2': (by, wave) => ({ to: ['emberdoor-orchestrator'], wave, status: 'complete', artifacts: [{ schema: 'plan.v1', path: 'plan.json' }], summary: TEXT }),
  'review.v1': () => ({ target: 'src', dimension: 'correctness', verdict: 'pass', findings: [], summary: TEXT }),
  'requirement.v1': () => ({ id: 'REQ-A-001', title: 'Log in', kind: 'functional', priority: 'must', acceptanceCriteria: [{ given: 'a person', when: 'they log in', then: 'they see their page' }] }),
  'adr.v1': () => ({ number: 1, title: 'Keep one database', status: 'accepted', date: '2026-12-31', context: TEXT, decision: 'We keep one database.', options: [{ name: 'one', pros: ['simple'], cons: ['shared'] }, { name: 'two', pros: ['apart'], cons: ['more work'] }], consequences: { positive: [], negative: ['one more dependency'], risks: [] } }),
  'risk.v1': () => ({ id: 'RISK-A-001', title: 'A stolen password', category: 'security', probability: 0.2, impactEur: 1000, mitigation: 'Limit the attempts.', owner: 'security-architect', status: 'open' }),
  'estimate.v1': () => ({ scope: 'Login', items: [{ label: 'Build', optimistic: 1, likely: 2, pessimistic: 3, unit: 'days' }], assumptions: [TEXT] }),
  'finding.v1': () => ({ id: 'F-1', severity: 'medium', title: 'No limit', summary: TEXT, failureScenario: 'Somebody tries every password.', confidence: 'high', verdict: 'confirmed' }),
};
const problems = (d) => { const { schema } = [d].flat()[0]; return artifactProblems(schema, loadSchema(schema), d); };

/** The project after the wave: what each task wrote, a signed review for its `signs`, and the receipt of a test run. */
async function done(wave, { seen, sign = true }) {
  const root = temp('book-');
  const git = (...a) => String(execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: root, stdio: 'pipe' })).trim();
  git('init', '-q');
  put(root, 'a.txt', '1'); git('add', 'a.txt'); git('commit', '-q', '-m', 'x');
  put(root, '.emberdoor/scratch/receipts/s1/turn.json', { schema: 'receipt.v1', createdAt: '2026-12-31T10:00:00.000Z', state: 'verified', reason: null, claim: { requires: ['test'] }, git: { commit: git('rev-parse', 'HEAD') }, commands: [{ command: 'npm test', kind: 'test', exitCode: 0, startedAfterLastEdit: true }], limitations: [], acceptedBy: null });
  if (wave.gate.includes('cash_forecast_adds_up_and_is_passed_on')) cashProject(root);
  const write = (name, doc) => {
    assert.deepEqual(problems(doc), [], `${wave.id} ${name}`);
    const file = put(root, `.emberdoor/blackboard/${wave.id}/${name}.json`, doc);
    if (!seen) return;
    fs.mkdirSync(path.join(root, '.emberdoor/metrics'), { recursive: true });
    fs.appendFileSync(path.join(root, '.emberdoor/metrics/events.jsonl'), `${JSON.stringify({ kind: 'artifact_written', file: `${wave.id}/${name}.json`, observed: name.replace(/\.review$/, ''), sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') })}\n`);
  };
  let more = {};
  if (wave.gate.includes('legal_knows_every_new_country')) {
    const { signals } = crossBorderProject(root);
    write('tax-position-analyst.signals', signals.map((s) => ({ ...s, disposition: { outcome: 'dispatched', to: s.suggestedOwner, by: 'emberdoor-orchestrator' } })));
    more = { artifacts: await uncoveredPaper(root, { yes: true }) };
  }
  for (const { agent, contract, signs } of wave.tasks) {
    const own = signs.length && contract === 'review.v1' ? null : contract ?? (wave.perFinding ? 'finding.v1' : 'handoff.v2');
    if (own) write(agent, { schema: own, producedBy: agent, ...DOCS[own](agent, wave.id), ...more });
    if (signs.length && sign) write(`${agent}.review`, { schema: 'review.v1', producedBy: `${agent}.review`, ...DOCS['review.v1'](), summary: `Holds: ${signs.join(', ')}.` });
  }
  return root;
}
function gate(root, wave) {
  const plan = { schema: 'plan.v1', producedBy: 'x', goal: 'g', waves: [{ id: wave.id, gate: Object.fromEntries(wave.gate.map((k) => [k, true])), tasks: wave.tasks.map((t, i) => ({ id: `t${i}`, agent: t.agent, description: TEXT })) }] };
  const r = spawnSync(process.execPath, [path.join(CORE, 'scripts/playbook-gate.mjs'), put(root, 'plan.json', plan), wave.id], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

assert.ok(BOOKS.length >= 3);
for (const file of BOOKS) {
  const text = fs.readFileSync(file, 'utf8');
  const waves = playbookWaves(text);
  const name = path.basename(file, '.yaml');
  test(`${name}: every wave passes its own gate with the work of its own agents`, async () => {
    assert.ok(waves.length);
    assert.equal(waves.length, text.match(/^ {2}- id:/gm).length, 'every wave of the file was read');
    for (const wave of waves) {
      assert.ok(wave.tasks.length && wave.gate.length, wave.id);
      const r = gate(await done(wave, { seen: true }), wave);
      assert.equal(r.code, 0, `${wave.id}\n${r.text}`);
    }
  });
  test(`${name}: with no hook that sees who writes, a signed key is not measured, and never failed`, async () => {
    for (const wave of waves) {
      const signed = wave.tasks.some((t) => t.signs.length);
      const r = gate(await done(wave, { seen: false }), wave);
      assert.equal(r.code, signed ? 2 : 0, `${wave.id}\n${r.text}`);
      if (signed) assert.match(r.text, /no hook saw who wrote it/);
    }
  });
  test(`${name}: every agent is installed, and every key that an agent answers is signed in its wave`, async () => {
    const agents = new Map(agentsHere().map((a) => [a.name, `${a.plugin}:${a.name}`]));
    for (const wave of waves) for (const t of wave.tasks) {
      assert.ok(agents.has(t.agent), t.agent);
      for (const key of t.signs) assert.equal(gateRules()[key]?.by, agents.get(t.agent), key);
    }
    assert.deepEqual(unsignedKeys(fs.readFileSync(file, 'utf8')), []);
    for (const wave of waves.filter((w) => w.tasks.some((t) => t.signs.length))) assert.equal(gate(await done(wave, { seen: true, sign: false }), wave).code, 1, `${wave.id}: nobody signed`);
  });
}

test('cash-forecast: a week below zero that nobody was told about keeps the wave open, whatever the agent says', async () => {
  const [wave] = playbookWaves(fs.readFileSync(path.join(CORE, 'playbooks/cash-forecast.yaml'), 'utf8'));
  const root = await done(wave, { seen: true });
  const { signals } = cashProject(root, { below: true });
  const silent = gate(root, wave);
  assert.equal(silent.code, 1, silent.text);
  assert.match(silent.text, /fail {2}cash_forecast_adds_up_and_is_passed_on: .*no signal tells emberdoor-deals/);
  const send = (list) => put(root, `.emberdoor/blackboard/${wave.id}/treasury-analyst.signals.json`, list);
  send(signals);
  assert.match(gate(root, wave).text, /fail {2}every_signal_has_a_disposition/, 'told, and not answered yet');
  send(signals.map((s) => ({ ...s, disposition: { outcome: 'dispatched', to: s.suggestedOwner, by: 'emberdoor-orchestrator', reason: TEXT } })));
  const told = gate(root, wave);
  assert.equal(told.code, 0, told.text);
});

test('a playbook that asks for a signature nobody in the wave gives is named', () => {
  const book = 'waves:\n  - id: a\n    parallel:\n      - agent: context-broker\n        contract: handoff.v2\n    gate:\n      scope_is_bounded: true\n      all_artifacts_valid: true\n';
  assert.deepEqual(unsignedKeys(book), ['the wave a has the gate key scope_is_bounded, and no task of context-broker in it says that it signs it']);
  assert.deepEqual(unsignedKeys(book.replace('handoff.v2\n', 'handoff.v2\n        signs: [scope_is_bounded]\n')), []);
});

test('a key that nobody registered is a question to the person, with its value, and not a failure', () => {
  const root = temp('book-');
  put(root, '.emberdoor/blackboard/w/a.json', { schema: 'review.v1', producedBy: 'a', ...DOCS['review.v1']() });
  const plan = { schema: 'plan.v1', producedBy: 'x', goal: 'g', waves: [{ id: 'w', gate: { all_artifacts_valid: true, maxDurationSeconds: 600 }, tasks: [{ id: 't', agent: 'a', description: TEXT }] }] };
  const r = spawnSync(process.execPath, [path.join(CORE, 'scripts/playbook-gate.mjs'), put(root, 'plan.json', plan), 'w'], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /question {2}maxDurationSeconds: 600: .*ask the person/);
  assert.match(r.stdout, /pass {2}all_artifacts_valid/);
});

test('the orchestrator does not obey the script yet, and answers the signals before it looks at the gate', () => {
  const skill = fs.readFileSync(path.join(CORE, 'skills/orchestrate/SKILL.md'), 'utf8');
  const agent = fs.readFileSync(path.join(CORE, 'agents/emberdoor-orchestrator.md'), 'utf8');
  for (const text of [skill, agent]) {
    assert.doesNotMatch(text, /do not judge a key yourself/);
    assert.match(text, /`signs`/);
  }
  assert.ok(skill.indexOf('**Answer the signals.**') < skill.indexOf('**Gate.**'));
  assert.doesNotMatch(fs.readFileSync(path.join(CORE, 'skills/orchestrate/references/playbook-format.md'), 'utf8'), /there is no gate evaluator/);
});
