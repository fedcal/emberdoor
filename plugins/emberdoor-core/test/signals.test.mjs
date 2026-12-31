// signal.v1 (ROADMAP M15): what one agent may send, what becomes of it, and what doctor says.
// The waves here are fixtures driven through the real MCP server and the real CLI. No model runs.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';
import { ensureDirs } from '../lib/emberdoor.mjs';
import { signalProblems, signalListProblems } from '../lib/signals.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WAVE = 'implementation';

const signal = (n, over = {}) => ({
  id: `SIG-${n}`, domain: 'legal', suggestedOwner: 'emberdoor-legal', claim: `Fact number ${n}.`, basis: 'observed',
  evidence: [{ kind: 'file', ref: 'src/export.js:10' }], asksFor: 'Is this covered?', urgency: 'before-release', trigger: 'Writing the export.', ...over,
});
const signals = (...n) => n.map((i) => signal(i));
const by = 'emberdoor-orchestrator';

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-signals-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  ensureDirs(root);
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}\n');
  return root;
}
const env = (root) => ({ ...process.env, EMBERDOOR_PROJECT_DIR: root, CLAUDE_PROJECT_DIR: root });

/** One tool call to a real server process: { text, isError }. */
function call(root, name, args) {
  const input = [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }].map((m) => `${JSON.stringify(m)}\n`).join('');
  const r = spawnSync(process.execPath, [path.join(CORE, 'mcp', 'server.mjs')], { input, env: env(root), cwd: root, encoding: 'utf8' });
  const answer = r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.id === 2);
  assert.ok(answer?.result, `no answer: ${r.stdout}${r.stderr}`);
  return { text: answer.result.content[0].text, isError: answer.result.isError === true };
}
const write = (root, agent, data, wave = WAVE) => call(root, 'blackboard_write', { wave, agent, schema: 'signal.v1', data });
const stored = (root, agent, wave = WAVE) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'blackboard', wave, `${agent}.json`), 'utf8'));
const doctor = (root) => spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'doctor'], { env: env(root), cwd: root, encoding: 'utf8' }).stdout;

describe('what one agent may send', () => {
  test('three signals are accepted and a fourth is rejected, with nothing written', (t) => {
    const root = project(t);
    const four = write(root, 'spring-engineer.signals', signals(1, 2, 3, 4));
    assert.equal(four.isError, true);
    assert.match(four.text, /at most 3 signals/);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'blackboard', WAVE)), false);
    assert.equal(write(root, 'spring-engineer.signals', signals(1, 2, 3)).isError, false);
  });

  test('a fourth sent on its own is rejected too: it would replace the three', (t) => {
    const root = project(t);
    write(root, 'spring-engineer.signals', signals(1, 2, 3));
    const r = write(root, 'spring-engineer.signals', signals(4));
    assert.equal(r.isError, true);
    assert.match(r.text, /SIG-1, SIG-2, SIG-3/);
    assert.deepEqual(stored(root, 'spring-engineer.signals').map((s) => s.id), ['SIG-1', 'SIG-2', 'SIG-3']);
    assert.equal(write(root, 'spring-engineer.signals', signals(1, 2, 3, 4)).isError, true);
  });

  test('one object counts as a list of one', (t) => {
    const root = project(t);
    assert.equal(write(root, 'spring-engineer.signals', signal(1)).isError, false);
    assert.equal(write(root, 'spring-engineer.signals', signal(2)).isError, true, 'it would replace the first');
    assert.equal(write(root, 'spring-engineer.signals', signals(1, 2)).isError, false);
  });

  test('signals go under a name of their own, so that they never replace the artifact of the agent', (t) => {
    const r = write(project(t), 'spring-engineer', signals(1));
    assert.equal(r.isError, true);
    assert.match(r.text, /spring-engineer\.signals/);
  });

  test('contract_validate gives the answer the write would give', (t) => {
    const root = project(t);
    const dry = (data) => call(root, 'contract_validate', { schema: 'signal.v1', agent: 'spring-engineer.signals', data }).text;
    assert.match(dry(signals(1, 2, 3)), /^VALID/);
    assert.match(dry(signals(1, 2, 3, 4)), /at most 3 signals/);
  });

  test('`emberdoor validate` reads the list as it was written, and refuses four', (t) => {
    const root = project(t);
    const validate = (list) => {
      const file = path.join(root, 'list.json');
      fs.writeFileSync(file, JSON.stringify(list.map((s) => ({ schema: 'signal.v1', producedBy: 'x.signals', ...s }))));
      return spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'validate', 'signal.v1', file], { env: env(root), cwd: root, encoding: 'utf8' });
    };
    assert.equal(validate(signals(1, 2, 3)).status, 0);
    const four = validate(signals(1, 2, 3, 4));
    assert.equal(four.status, 1);
    assert.match(four.stderr, /at most 3 signals/);
  });

  test('two signals with one id are refused', () => {
    assert.match(signalListProblems([signal(1), signal(1)]).join(), /SIG-1/);
    assert.deepEqual(signalListProblems(signals(1, 2, 3)), []);
  });
});

describe('the rules the schema cannot express', () => {
  const rule = (over) => signalProblems({ schema: 'signal.v1', producedBy: 'spring-engineer.signals', ...signal(1), ...over }).join('; ');
  test('an observed signal has evidence; an inferred one may have none', () => {
    assert.match(rule({ evidence: [] }), /evidence/);
    assert.equal(rule({ evidence: [], basis: 'inferred' }), '');
  });
  test('each outcome needs what makes it checkable', () => {
    assert.match(rule({ disposition: { outcome: 'dispatched', by } }), /needs "to"/);
    assert.match(rule({ disposition: { outcome: 'discarded', by } }), /needs "reason"/);
    assert.match(rule({ disposition: { outcome: 'finding', by } }), /needs "ref"/);
    assert.equal(rule({ disposition: { outcome: 'discarded', by, reason: 'Out of scope.' } }), '');
  });
  test('a signal by analogy becomes a finding or is discarded, and is never sent on as it is', () => {
    assert.match(rule({ basis: 'analogy', disposition: { outcome: 'dispatched', by, to: 'privacy-engineer' } }), /analogy/);
    assert.equal(rule({ basis: 'analogy', disposition: { outcome: 'finding', by, ref: 'verify/evidence-verifier.json#F-1' } }), '');
  });
  test('the sender does not decide on its own signal', () => {
    for (const self of ['spring-engineer', 'spring-engineer.signals', 'emberdoor-dev:spring-engineer']) {
      assert.match(rule({ disposition: { outcome: 'discarded', by: self, reason: 'x' } }), /sender/, self);
    }
  });
  test('a document of another shape is not a crash', () => {
    for (const odd of [null, [], 'x', { disposition: 3 }, { disposition: null, evidence: 4 }]) assert.ok(Array.isArray(signalProblems(odd)));
  });
});

describe('a fixture wave', () => {
  test('three signals are pending until each has a disposition, and doctor says so both times', (t) => {
    const root = project(t);
    write(root, 'spring-engineer.signals', signals(1, 2));
    write(root, 'angular-engineer.signals', [signal(3, { basis: 'analogy', evidence: [] })]);
    const before = doctor(root);
    assert.match(before, /note\s+3 of 3 signals have no disposition/);
    for (const id of ['SIG-1', 'SIG-2', 'SIG-3']) assert.ok(before.includes(id), id);
    assert.match(before, /every blackboard artifact validates against its contract \(2 checked\)/);

    // The calls agents/emberdoor-orchestrator.md asks for at the end of a wave, made here by the test.
    const [one, two] = stored(root, 'spring-engineer.signals');
    const [three] = stored(root, 'angular-engineer.signals');
    const done = write(root, 'spring-engineer.signals', [
      { ...one, disposition: { outcome: 'dispatched', by, to: 'privacy-engineer' } },
      { ...two, disposition: { outcome: 'discarded', by, reason: 'The field is not exported any more.' } }]);
    assert.equal(done.isError, false, done.text);
    assert.match(doctor(root), /note\s+1 of 3 signals has no disposition/);
    write(root, 'angular-engineer.signals', [{ ...three, disposition: { outcome: 'finding', by, ref: 'verify/evidence-verifier.json#F-1' } }]);
    assert.match(doctor(root), /ok\s+every signal has a disposition \(3 read, 0 pending\)/);
  });

  test('no signal at all is said as such, and one doctor cannot read is not counted as answered', (t) => {
    const root = project(t);
    assert.match(doctor(root), /no signals on the blackboard \(0 read\)/);
    const dir = path.join(root, '.emberdoor', 'blackboard', WAVE);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'spring-engineer.signals.json'), '[{"schema":"signal.v1"');
    const out = doctor(root);
    assert.match(out, /CNM\s+signals: could-not-measure/);
    assert.doesNotMatch(out, /every signal has a disposition/);
  });

  test('four signals put there by hand fail the blackboard line of doctor', (t) => {
    const root = project(t);
    const dir = path.join(root, '.emberdoor', 'blackboard', WAVE);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'x.signals.json'), JSON.stringify(signals(1, 2, 3, 4).map((s) => ({ schema: 'signal.v1', producedBy: 'x.signals', ...s }))));
    assert.match(doctor(root), /FAIL\s+every blackboard artifact[^\n]*\n[^\n]*x\.signals\.json: 1 violation/);
  });
});

describe('who is told to do it', () => {
  const read = (...p) => fs.readFileSync(path.join(CORE, ...p), 'utf8');
  test('every wave of both playbooks has the gate, and the names they use are the real ones', () => {
    for (const name of ['audit', 'feature-delivery']) {
      const text = read('playbooks', `${name}.yaml`);
      const waves = text.match(/^ {2}- id: /gm).length;
      assert.equal(text.match(/^ {6}every_signal_has_a_disposition: true$/gm)?.length, waves, name);
      assert.match(text, /at most 3 signal\.v1/, name);
    }
  });
  test('the orchestrator asks for signals in the dispatch and answers each before the next wave', () => {
    const text = read('agents', 'emberdoor-orchestrator.md');
    for (const word of ['<agent>.signals', 'signal.v1', '`dispatched`', '`finding`', '`discarded`', 'emberdoor doctor']) assert.ok(text.includes(word), word);
  });
});
