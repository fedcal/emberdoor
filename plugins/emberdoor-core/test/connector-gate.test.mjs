/**
 * hooks/connector-gate.mjs (ROADMAP M17): the PreToolUse mcp__.* Tier 2 gate. Each test names the
 * item of the hook's VERIFIABLE BEHAVIOUR CONTRACT it pins. The hook is spawned as the runtime
 * spawns it; assertions are made on stdout and the exit status.
 *
 * What `ask` becomes in headless `claude -p` (a denial, in the default and dontAsk modes) was
 * measured once on Claude Code 2.1.337 and is recorded in ROADMAP M17; no test here starts a
 * Claude Code session.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { hookResult } from './hook-wire.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.join(HERE, '..');
const HOOK = path.join(CORE, 'hooks', 'connector-gate.mjs');
const PROFILES = path.join(CORE, 'profiles');
const MARKER = 'MARKER-91ab-never-echo';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project({ cfg, approvals, init = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-connector-gate-'));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  if (init) fs.mkdirSync(path.join(root, '.emberdoor'));
  if (cfg) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  if (approvals) fs.writeFileSync(path.join(root, '.emberdoor', 'approvals.json'), JSON.stringify(approvals));
  return root;
}

function gate(root, tool, { hook = HOOK, profiles = PROFILES, raw } = {}) {
  const input = raw ?? JSON.stringify({
    cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, session_id: 's', permission_mode: 'default',
    tool_input: { to: MARKER, body: MARKER },
  });
  const env = { ...process.env, EMBERDOOR_PROFILES_DIR: profiles };
  delete env.EMBERDOOR_PROJECT_DIR;
  delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync('node', [hook], { input, encoding: 'utf8', cwd: root, env });
  assert.ok(!r.stdout.includes(MARKER) && !r.stderr.includes(MARKER), 'tool_input leaked into the output (item 7)');
  const parsed = hookResult(r, 'connector-gate');
  if (!parsed) return null;
  const out = parsed.hookSpecificOutput;
  assert.equal(out.hookEventName, 'PreToolUse');
  return out;
}

describe('connector gate', () => {
  test('exit criterion: mcp__acme__send_invoice is gated with ask (item 4)', () => {
    const out = gate(project(), 'mcp__acme__send_invoice');
    assert.equal(out.permissionDecision, 'ask');
    assert.match(out.permissionDecisionReason, /mcp__acme__send_invoice is classified outward/);
    assert.match(out.permissionDecisionReason, /headless mode \(claude -p\).*denied/);
  });

  test('exit criterion: mcp__acme__list_invoices is not gated (item 3)', () => {
    assert.equal(gate(project(), 'mcp__acme__list_invoices'), null);
  });

  test('M26: a publish call of a social channel is gated with ask, as irreversible (item 4)', () => {
    for (const tool of ['mcp__acme_social__publish_post', 'mcp__acme_social__publishPost']) {
      const out = gate(project(), tool);
      assert.equal(out.permissionDecision, 'ask', tool);
      assert.match(out.permissionDecisionReason, new RegExp(`${tool} is classified irreversible`));
    }
  });

  test('Emberdoor\'s own server is never gated, so headless waves keep their memory (item 3)', () => {
    const root = project();
    assert.equal(gate(root, 'mcp__plugin_emberdoor-core_emberdoor__memory_write'), null);
    assert.equal(gate(root, 'mcp__emberdoor__blackboard_write'), null);
  });

  test('an unknown tool and an irreversible tool are asked (item 4)', () => {
    const root = project();
    assert.match(gate(root, 'mcp__acme__frobnicate').permissionDecisionReason, /unknown connector tool is outward/);
    const irr = gate(root, 'mcp__stripe__create_refund');
    assert.equal(irr.permissionDecision, 'ask');
    assert.match(irr.permissionDecisionReason, /classified irreversible/);
  });

  // Until 2026-12-05 an unparseable or empty payload also got no opinion here: the gate failed
  // open (Hazard H1). It is now denied as unreadable; a readable non-connector name is still silent.
  test('a non-connector name gets no opinion; an unparseable or empty payload is denied as unreadable (item 1)', () => {
    const root = project();
    assert.equal(gate(root, 'Bash'), null);
    for (const raw of ['{ nope', '', '{}']) {
      const out = gate(root, null, { raw });
      assert.equal(out.permissionDecision, 'deny', `payload ${JSON.stringify(raw)}`);
      assert.match(out.permissionDecisionReason, /connector-gate.*hook input was unreadable/);
    }
  });

  test('silent before emberdoor init, under enforcement off and under connectors.gate false (item 2)', () => {
    assert.equal(gate(project({ init: false }), 'mcp__acme__send_invoice'), null);
    assert.equal(gate(project({ cfg: { enforcement: 'off' } }), 'mcp__acme__send_invoice'), null);
    assert.equal(gate(project({ cfg: { connectors: { gate: false } } }), 'mcp__acme__send_invoice'), null);
  });

  test('enforcement warn still asks: a level never disables a gate whose own flag is on (fact-0009)', () => {
    assert.equal(gate(project({ cfg: { enforcement: 'warn' } }), 'mcp__acme__send_invoice').permissionDecision, 'ask');
    assert.equal(gate(project({ cfg: { enforcement: 'warn', connectors: { gate: true } } }), 'mcp__acme__send_invoice').permissionDecision, 'ask');
  });

  test('connectors.toolClasses demotes or promotes a tool', () => {
    assert.equal(gate(project({ cfg: { connectors: { toolClasses: { read: ['^mcp__acme__send_invoice$'] } } } }), 'mcp__acme__send_invoice'), null);
    const out = gate(project({ cfg: { connectors: { toolClasses: { irreversible: ['^mcp__acme__list_invoices$'] } } } }), 'mcp__acme__list_invoices');
    assert.match(out.permissionDecisionReason, /classified irreversible .*connectors\.toolClasses/);
  });

  test('a connectors key with any defect is ignored whole: the gate stays on and applies no override', () => {
    const mixed = { connectors: { toolClasses: { read: ['^mcp__acme__send_invoice$', '('] } } };
    assert.equal(gate(project({ cfg: mixed }), 'mcp__acme__send_invoice').permissionDecision, 'ask');
    const offWithTypo = { connectors: { gate: false, toolClass: {} } };
    assert.equal(gate(project({ cfg: offWithTypo }), 'mcp__acme__send_invoice').permissionDecision, 'ask');
  });

  test('item 7: no tool_input reaches the metrics file', () => {
    const root = project();
    gate(root, 'mcp__acme__send_invoice');
    const events = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
    assert.ok(fs.existsSync(events));
    const text = fs.readFileSync(events, 'utf8');
    assert.match(text, /"gate":"connector"/);
    assert.ok(!text.includes(MARKER));
  });

  test('an exception after classification still asks (fail closed)', (t) => {
    const plugin = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-gate-throw-'));
    t.after(() => fs.rmSync(plugin, { recursive: true, force: true }));
    for (const d of ['lib', 'data', 'scripts']) fs.cpSync(path.join(CORE, d), path.join(plugin, d), { recursive: true });
    fs.mkdirSync(path.join(plugin, 'hooks'));
    fs.copyFileSync(HOOK, path.join(plugin, 'hooks', 'connector-gate.mjs'));
    const scales = path.join(plugin, 'lib', 'scales.mjs');
    fs.writeFileSync(scales, fs.readFileSync(scales, 'utf8').replace('export function loadScales(file) {', "export function loadScales(file) { throw new Error('boom');"));
    const out = gate(project(), 'mcp__acme__send_invoice', { hook: path.join(plugin, 'hooks', 'connector-gate.mjs') });
    assert.equal(out.permissionDecision, 'ask');
    assert.match(out.permissionDecisionReason, /could not be classified \(boom\)/);
  });

  test('a missing table makes every connector call ask, Emberdoor\'s own included (item 6)', (t) => {
    const plugin = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-gate-plugin-'));
    t.after(() => fs.rmSync(plugin, { recursive: true, force: true }));
    for (const d of ['lib', 'scripts']) fs.cpSync(path.join(CORE, d), path.join(plugin, d), { recursive: true });
    fs.mkdirSync(path.join(plugin, 'hooks'));
    fs.copyFileSync(HOOK, path.join(plugin, 'hooks', 'connector-gate.mjs'));
    const hook = path.join(plugin, 'hooks', 'connector-gate.mjs');
    const root = project();
    for (const name of ['mcp__acme__list_invoices', 'mcp__plugin_emberdoor-core_emberdoor__memory_search']) {
      const out = gate(root, name, { hook });
      assert.equal(out.permissionDecision, 'ask', name);
      assert.match(out.permissionDecisionReason, /could not be read/);
    }
    fs.mkdirSync(path.join(plugin, 'data'));
    fs.writeFileSync(path.join(plugin, 'data', 'outward-tools.json'), '{ "schema": "outward-tools.v1" }');
    assert.match(gate(root, 'mcp__acme__list_invoices', { hook }).permissionDecisionReason, /malformed/);
  });
});

describe('connector gate under scale: enterprise (two-person rule)', () => {
  const tool = 'mcp__acme__send_invoice';
  const entry = { tool, preparer: 'alice', approver: 'bob', expires: '2999-12-31', ref: 'TICKET-1' };

  test('no attestation: deny, naming .emberdoor/approvals.json (item 5)', () => {
    const out = gate(project({ cfg: { scale: 'enterprise' } }), tool);
    assert.equal(out.permissionDecision, 'deny');
    assert.match(out.permissionDecisionReason, /approver distinct from the preparer/);
    assert.match(out.permissionDecisionReason, /\.emberdoor\/approvals\.json \(state: none\)/);
  });

  test('preparer and approver the same person, expired, or without expiry: deny', () => {
    for (const [bad, state] of [[{ approver: 'Alice' }, 'same-person'], [{ expires: '2000-01-01' }, 'expired'], [{ expires: undefined }, 'invalid']]) {
      const out = gate(project({ cfg: { scale: 'enterprise' }, approvals: { approvals: [{ ...entry, ...bad }] } }), tool);
      assert.equal(out.permissionDecision, 'deny', state);
      assert.match(out.permissionDecisionReason, new RegExp(`state: ${state}`));
    }
  });

  test('an active attestation: still ask, naming the approver', () => {
    const out = gate(project({ cfg: { scale: 'enterprise' }, approvals: { approvals: [entry] } }), tool);
    assert.equal(out.permissionDecision, 'ask');
    assert.match(out.permissionDecisionReason, /Approver attested .*bob \(preparer alice/);
  });

  test('a read tool needs no attestation even under enterprise', () => {
    assert.equal(gate(project({ cfg: { scale: 'enterprise' } }), 'mcp__acme__list_invoices'), null);
  });

  test('solo and sme ask without an attestation; an unknown scale fails closed to enterprise', () => {
    assert.equal(gate(project({ cfg: { scale: 'solo' } }), tool).permissionDecision, 'ask');
    assert.equal(gate(project({ cfg: { scale: 'sme' } }), tool).permissionDecision, 'ask');
    assert.equal(gate(project({ cfg: { scale: 'enterprize' } }), tool).permissionDecision, 'deny');
  });

  test('an unreadable scale matrix: an unset scale asks, a set scale needs an approver', (t) => {
    // An installation whose own bundled matrix is broken. EMBERDOOR_PROFILES_DIR is not a way to
    // hand the gate a matrix: in an initialised project it is ignored (lib/profiles-dir.mjs, #161).
    const plugin = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-gate-install-'));
    t.after(() => fs.rmSync(plugin, { recursive: true, force: true }));
    for (const d of ['lib', 'data', 'hooks', 'scripts']) fs.cpSync(path.join(CORE, d), path.join(plugin, d), { recursive: true });
    fs.mkdirSync(path.join(plugin, 'profiles'));
    fs.writeFileSync(path.join(plugin, 'profiles', 'scales.json'), '{ broken');
    const hook = path.join(plugin, 'hooks', 'connector-gate.mjs');
    assert.equal(gate(project(), tool, { hook }).permissionDecision, 'ask');
    const out = gate(project({ cfg: { scale: 'solo' } }), tool, { hook });
    assert.equal(out.permissionDecision, 'deny');
    assert.match(out.permissionDecisionReason, /could not be read, so the strictest rule applies/);
  });
});

test('hooks.json registers the gate on PreToolUse mcp__.*, in exec form', () => {
  const hooks = JSON.parse(fs.readFileSync(path.join(CORE, 'hooks', 'hooks.json'), 'utf8')).hooks;
  const group = hooks.PreToolUse.find((g) => g.matcher === 'mcp__.*');
  assert.ok(group);
  assert.equal(group.hooks[0].command, 'node');
  assert.deepEqual(group.hooks[0].args, ['${CLAUDE_PLUGIN_ROOT}/hooks/connector-gate.mjs']);
});
