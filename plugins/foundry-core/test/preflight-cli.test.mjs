/**
 * M95 compatibility preflight, end to end: `foundry doctor`, the SessionStart hook, the
 * `runtime.unsupported` setting and the block in the three PreToolUse gates.
 *
 * The version reaches the code the way it does in a session: through AI_AGENT, or through a
 * `claude` on PATH. A test without AI_AGENT always puts its own `claude` stub first on PATH, so
 * the developer's installed Claude Code never decides a result.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hookResult } from './hook-wire.mjs';
import { readConfig, gatePolicy } from '../lib/foundry.mjs';
import { gateRuntimeBlock, sessionPreflightMessage, doctorPreflightChecks, runPreflight } from '../lib/preflight.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.join(HERE, '..');
const CLI = path.join(CORE, 'bin', 'foundry.mjs');
const hook = (name) => path.join(CORE, 'hooks', `${name}.mjs`);
const BUDGET = 3000;

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))); temps.push(d); return d; };
const HOME = tmp('foundry-pf-home-');

/** A directory holding a `claude` that prints `line` and exits with `status`, for POSIX and Windows. */
function claudeStub(line, status = 0) {
  const dir = tmp('foundry-pf-bin-');
  fs.writeFileSync(path.join(dir, 'claude'), `#!/bin/sh\n${line ? `echo "${line}"\n` : ''}exit ${status}\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'claude.cmd'), `@echo off\r\n${line ? `echo ${line}\r\n` : ''}exit /b ${status}\r\n`);
  return dir;
}
const FAILING_CLAUDE = claudeStub('', 3);

/** The environment of a run: AI_AGENT as given, or absent with `stub` first on PATH. */
function envFor({ agent = null, stub = FAILING_CLAUDE, extra = {} } = {}) {
  const env = { ...process.env, HOME, USERPROFILE: HOME, ...extra };
  for (const k of ['AI_AGENT', 'CLAUDE_PROJECT_DIR', 'FOUNDRY_PROJECT_DIR', 'CLAUDECODE']) delete env[k];
  if (agent) env.AI_AGENT = `claude-code_${agent.replace(/\./g, '-')}_harness`;
  else {
    const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
    env[key] = `${stub}${path.delimiter}${env[key] || ''}`;
  }
  return env;
}

function project(config = null, { overrides = null } = {}) {
  const dir = tmp('foundry-pf-');
  fs.mkdirSync(path.join(dir, '.git'));
  // A stack marker: with none, doctor's verify-profile line is could-not-measure and the run exits 2 (M94).
  fs.writeFileSync(path.join(dir, 'go.mod'), 'module example.test\n');
  const r = spawnSync(process.execPath, [CLI, 'init'], { cwd: dir, env: envFor({ agent: '2.1.337' }), encoding: 'utf8', timeout: BUDGET * 5 });
  assert.equal(r.status, 0, r.stderr);
  if (config) {
    const file = path.join(dir, '.foundry', 'config.json');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...config }, null, 2));
  }
  if (overrides) fs.writeFileSync(path.join(dir, '.foundry', 'overrides.json'), JSON.stringify({ overrides }, null, 2));
  return dir;
}

const doctor = (dir, opts) => spawnSync(process.execPath, [CLI, 'doctor'], { cwd: dir, env: envFor(opts), encoding: 'utf8', timeout: 60000 });
function runHook(name, dir, input, opts) {
  return spawnSync(process.execPath, [hook(name)], {
    cwd: dir, env: envFor(opts), encoding: 'utf8', timeout: BUDGET * 3,
    input: JSON.stringify({ session_id: 'pf-session-1', cwd: dir, ...input }),
  });
}
const sessionStart = (dir, opts, input = {}) => {
  const r = runHook('session-start', dir, { hook_event_name: 'SessionStart', source: 'startup', ...input }, opts);
  assert.equal(r.status, 0, `SessionStart must never fail or block: ${r.stderr}`);
  assert.equal(r.stderr, '');
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
};
const bash = (dir, opts, command = 'ls', input = {}) => hookResult(runHook('guard-bash', dir, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, ...input }, opts), 'guard-bash');
const decision = (out) => out?.hookSpecificOutput?.permissionDecision ?? null;
const reasonOf = (out) => out?.hookSpecificOutput?.permissionDecisionReason ?? '';
const today = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

describe('foundry doctor: one line per protection', () => {
  test('every floor met: three "protection active" lines and exit 0', () => {
    const r = doctor(project(), { agent: '2.1.337' });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /^ {2}ok {3}Claude Code 2\.1\.337 \(read from AI_AGENT/m);
    assert.equal((r.stdout.match(/^ {2}ok {3}protection active: /gm) || []).length, 3, r.stdout);
    assert.doesNotMatch(r.stdout, /INACTIVE|could-not-measure on/);
  });

  test('below the PreSkillShellCommand floor: FAIL naming guard-bash and skill-injected commands, exit 1', () => {
    const r = doctor(project(), { agent: '2.1.330' });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /^ FAIL {2}protection INACTIVE on Claude Code 2\.1\.330: shell commands that a skill injects .*guard-bash/m);
    assert.match(r.stdout, /needs Claude Code 2\.1\.332 or later/);
    assert.match(r.stdout, /Upgrade Claude Code/);
    assert.match(r.stdout, /^ {2}ok {3}protection active: a gate that outlasts its timeout/m);
  });

  test('the version cannot be determined: CNM for it and for every protection, exit 2, and nothing reads as active', () => {
    const r = doctor(project(), { agent: null });
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /^ CNM {3}Claude Code version: could-not-measure — AI_AGENT is not set and `claude --version` failed \(exit 3\)/m);
    assert.equal((r.stdout.match(/^ CNM {3}protection could-not-measure: /gm) || []).length, 3, r.stdout);
    assert.doesNotMatch(r.stdout, /protection active/);
    assert.match(r.stdout, /could not measure \(could-not-measure\): exit 2/);
  });

  test('without AI_AGENT the `claude` on PATH is asked, and the line says so', () => {
    const r = doctor(project(), { agent: null, stub: claudeStub('2.1.330 (Claude Code)') });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /^ {2}ok {3}Claude Code 2\.1\.330 \(the `claude` on PATH; a session that is already running may be another version\)/m);
    assert.match(r.stdout, /protection INACTIVE on Claude Code 2\.1\.330/);
  });

  test('between the floors and the one headless measurement: CNM for that protection, exit 2', () => {
    const r = doctor(project(), { agent: '2.1.335' });
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /^ CNM {3}protection could-not-measure on Claude Code 2\.1\.335: in headless mode/m);
    assert.match(r.stdout, /measured on 2\.1\.337 only/);
    assert.equal((r.stdout.match(/protection active: /g) || []).length, 2);
  });

  test('a protection whose flag is off does not fail on an old version: a note', () => {
    const r = doctor(project({ enforcement: 'off' }), { agent: '2.1.200' });
    assert.doesNotMatch(r.stdout, /INACTIVE/);
    assert.equal((r.stdout.match(/^ note {2}protection off by configuration: /gm) || []).length, 3, r.stdout);
  });

  test('enforcement "warn" keeps the protections on, so an old version still fails (fact-0009)', () => {
    const r = doctor(project({ enforcement: 'warn' }), { agent: '2.1.330' });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /protection INACTIVE on Claude Code 2\.1\.330/);
  });

  test('an unreadable data file is could-not-measure, never a clean result', () => {
    const r = runPreflight({ cfg: { enforcement: 'gate' }, env: { AI_AGENT: 'claude-code_2-1-339_harness' }, file: path.join(HERE, 'missing-runtime-support.json') });
    assert.match(r.error, /runtime-support/);
    const checks = doctorPreflightChecks(r);
    assert.ok(checks.length >= 1 && checks.every((c) => c.status === 'cnm'), JSON.stringify(checks));
    assert.match(sessionPreflightMessage(r), /cannot confirm/);
  });
});

describe('the runtime.unsupported setting', () => {
  const cfgOf = (value) => { const dir = project(value === undefined ? null : { runtime: value }); return readConfig(dir); };

  test('the documented default is "warn"', () => {
    const { config, issues } = cfgOf(undefined);
    assert.deepEqual(config.runtime, { unsupported: 'warn' });
    assert.deepEqual(issues, []);
  });

  test('"block" and "warn" are accepted', () => {
    assert.deepEqual(cfgOf({ unsupported: 'block' }).config.runtime, { unsupported: 'block' });
    assert.deepEqual(cfgOf({ unsupported: 'block' }).issues, []);
    assert.deepEqual(cfgOf({ unsupported: 'warn' }).issues, []);
  });

  test('a wrong value or an unknown sub-key is refused, named, and the default is used', () => {
    for (const bad of [{ unsupported: 'blok' }, 'block', { unsupported: 'block', extra: 1 }, {}, { unsupported: true }]) {
      const { config, issues } = cfgOf(bad);
      assert.deepEqual(config.runtime, { unsupported: 'warn' }, JSON.stringify(bad));
      assert.equal(issues.length, 1, JSON.stringify(bad));
      assert.match(issues[0], /"runtime" must be an object of the form \{ "unsupported": "warn" \} or \{ "unsupported": "block" \}/);
    }
  });

  test('doctor names a refused value', () => {
    const r = doctor(project({ runtime: { unsupported: 'blok' } }), { agent: '2.1.337' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /"runtime" must be/);
  });

  test('across governing .foundry directories the strictest wins: one "block" is "block"', () => {
    const outer = project({ runtime: { unsupported: 'block' } });
    const inner = path.join(outer, 'packages', 'app');
    fs.mkdirSync(path.join(inner, '.foundry'), { recursive: true });
    fs.writeFileSync(path.join(inner, '.foundry', 'config.json'), JSON.stringify({ runtime: { unsupported: 'warn' } }));
    assert.equal(gatePolicy(inner).cfg.runtime.unsupported, 'block');
    assert.equal(gatePolicy(project()).cfg.runtime.unsupported, 'warn');
    assert.equal(decision(bash(inner, { agent: '2.1.330' })), 'deny');
  });
});

describe('SessionStart tells the user, and never blocks', () => {
  test('an inactive protection: a message for the user and the same text ahead of the project state', () => {
    const out = sessionStart(project(), { agent: '2.1.330' });
    assert.match(out.systemMessage, /Foundry preflight: Claude Code 2\.1\.330 does not run 1 protection/);
    assert.match(out.systemMessage, /NOT ACTIVE: commands that a skill injects/);
    assert.match(out.systemMessage, /upgrade Claude Code/);
    const ctx = out.hookSpecificOutput.additionalContext;
    assert.ok(ctx.includes(out.systemMessage));
    assert.ok(ctx.indexOf('Foundry preflight') < ctx.indexOf('# Foundry project state'), 'the preflight must come before the part truncation can cut');
    assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  });

  test('once per session: the second start of the same session keeps the context and drops the user message', () => {
    const dir = project();
    const first = sessionStart(dir, { agent: '2.1.330' }, { session_id: 'once-a' });
    const second = sessionStart(dir, { agent: '2.1.330' }, { session_id: 'once-a', source: 'compact' });
    const other = sessionStart(dir, { agent: '2.1.330' }, { session_id: 'once-b' });
    assert.ok(first.systemMessage);
    assert.equal(second.systemMessage, undefined);
    assert.match(second.hookSpecificOutput.additionalContext, /Foundry preflight/);
    assert.ok(other.systemMessage);
  });

  test('the same session on another version is told again', () => {
    const dir = project();
    sessionStart(dir, { agent: '2.1.330' }, { session_id: 'ver-a' });
    const again = sessionStart(dir, { agent: '2.1.290' }, { session_id: 'ver-a', source: 'resume' });
    assert.match(again.systemMessage, /2\.1\.290 does not run 2 protections/);
  });

  test('a start with no session id is always told', () => {
    const dir = project();
    for (let i = 0; i < 2; i += 1) assert.ok(sessionStart(dir, { agent: '2.1.330' }, { session_id: undefined }).systemMessage);
  });

  test('every protection active: no message and no preflight text', () => {
    const out = sessionStart(project(), { agent: '2.1.337' });
    assert.equal(out.systemMessage, undefined);
    assert.doesNotMatch(out.hookSpecificOutput.additionalContext, /preflight/i);
    assert.match(out.hookSpecificOutput.additionalContext, /# Foundry project state/);
  });

  test('the version could not be read: says so, and never claims the protections are active', () => {
    const out = sessionStart(project(), { agent: null });
    assert.match(out.systemMessage, /could not read the Claude Code version/);
    assert.match(out.systemMessage, /cannot confirm/);
    assert.doesNotMatch(JSON.stringify(out), /all protections active|protections are active/i);
  });

  test('at "block" the message says calls are denied, and the session still starts', () => {
    const out = sessionStart(project({ runtime: { unsupported: 'block' } }), { agent: '2.1.330' });
    assert.match(out.systemMessage, /are denied until this is resolved/);
  });

  test('protections switched off: silence', () => {
    const out = sessionStart(project({ enforcement: 'off' }), { agent: '2.1.200' });
    assert.equal(out.systemMessage, undefined);
    assert.doesNotMatch(out.hookSpecificOutput.additionalContext, /preflight/i);
  });

  test('a project that never ran foundry init gets nothing', () => {
    const dir = tmp('foundry-pf-bare-');
    assert.equal(sessionStart(dir, { agent: '2.1.330' }), null);
  });

  test('a small index budget does not cut the preflight text', () => {
    const out = sessionStart(project({ indexTokenBudget: 60 }), { agent: '2.1.330' });
    assert.match(out.hookSpecificOutput.additionalContext, /NOT ACTIVE: commands that a skill injects/);
  });
});

describe('runtime.unsupported "block": gated calls are denied with the reason', () => {
  const block = { runtime: { unsupported: 'block' } };

  test('the first Bash call is denied, naming the version, the gap and the upgrade', () => {
    const out = bash(project(block), { agent: '2.1.330' });
    assert.equal(decision(out), 'deny');
    assert.match(reasonOf(out), /Foundry preflight blocked this call: Claude Code 2\.1\.330 does not run a protection/);
    assert.match(reasonOf(out), /commands that a skill injects/);
    assert.match(reasonOf(out), /Upgrade Claude Code to 2\.1\.332 or later/);
    assert.doesNotMatch(reasonOf(out), /"warn"|enforcement/);
  });

  test('a file write and an MCP call are denied too', () => {
    const dir = project(block);
    const write = hookResult(runHook('guard-write', dir, { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(dir, 'new.txt'), content: 'x' } }, { agent: '2.1.330' }), 'guard-write');
    assert.equal(decision(write), 'deny');
    assert.match(reasonOf(write), /2\.1\.330/);
    const mcp = hookResult(runHook('connector-gate', dir, { hook_event_name: 'PreToolUse', tool_name: 'mcp__notes__read_note', tool_input: {} }, { agent: '2.1.330' }), 'connector-gate');
    assert.equal(decision(mcp), 'deny');
    assert.match(reasonOf(mcp), /2\.1\.330/);
    // The connector gate's own switch does not switch this one off.
    const off = project({ ...block, connectors: { gate: false } });
    const mcpOff = hookResult(runHook('connector-gate', off, { hook_event_name: 'PreToolUse', tool_name: 'mcp__notes__read_note', tool_input: {} }, { agent: '2.1.330' }), 'connector-gate');
    assert.equal(decision(mcpOff), 'deny');
  });

  test('the default "warn" denies nothing', () => {
    assert.equal(bash(project(), { agent: '2.1.330' }), null);
    assert.equal(bash(project(), { agent: null }), null);
  });

  test('"block" on a version that runs every protection denies nothing', () => {
    assert.equal(bash(project(block), { agent: '2.1.337' }), null);
  });

  test('"block" with a protection that is only unmeasured denies nothing', () => {
    assert.equal(bash(project(block), { agent: '2.1.335' }), null);
  });

  test('"block" with an unreadable version denies: fail closed', () => {
    const out = bash(project(block), { agent: null });
    assert.equal(decision(out), 'deny');
    assert.match(reasonOf(out), /could not read the Claude Code version/);
  });

  test('"block" asks the `claude` on PATH when AI_AGENT is absent', () => {
    assert.equal(bash(project(block), { agent: null, stub: claudeStub('2.1.339 (Claude Code)') }), null);
    assert.equal(decision(bash(project(block), { agent: null, stub: claudeStub('2.1.300 (Claude Code)') })), 'deny');
  });

  test('enforcement "warn" does not turn the block into a prompt (fact-0009)', () => {
    assert.equal(decision(bash(project({ ...block, enforcement: 'warn' }), { agent: '2.1.330' })), 'deny');
  });

  test('enforcement "off" switches it off with every other gate', () => {
    assert.equal(bash(project({ ...block, enforcement: 'off' }), { agent: '2.1.330' }), null);
  });

  test('a dated override recorded by a person lifts it; an expired one does not', () => {
    const live = project(block, { overrides: [{ gate: 'runtime-unsupported', reason: 'upgrade booked', expires: today(7) }] });
    assert.equal(bash(live, { agent: '2.1.330' }), null);
    const old = project(block, { overrides: [{ gate: 'runtime-unsupported', reason: 'upgrade booked', expires: today(-1) }] });
    assert.equal(decision(bash(old, { agent: '2.1.330' })), 'deny');
  });

  test('the block is recorded in the gate log under its own id', () => {
    const dir = project(block);
    bash(dir, { agent: '2.1.330' });
    const log = fs.readFileSync(path.join(dir, '.foundry', 'metrics', 'events.jsonl'), 'utf8');
    assert.match(log, /"kind":"gate_blocked","gate":"runtime-unsupported"/);
  });

  test('at "warn" the gates never look for the version: no detection, no subprocess', () => {
    let calls = 0;
    const detect = () => { calls += 1; return { version: '2.1.200', source: 'env' }; };
    assert.equal(gateRuntimeBlock({ chain: [], cfg: { enforcement: 'gate', runtime: { unsupported: 'warn' } } }, { detect }), null);
    assert.equal(gateRuntimeBlock({ chain: [], cfg: { enforcement: 'gate' } }, { detect }), null);
    assert.equal(calls, 0);
    assert.match(gateRuntimeBlock({ chain: [project()], cfg: { enforcement: 'gate', runtime: { unsupported: 'block' } } }, { detect }).reason, /2\.1\.200/);
    assert.equal(calls, 1);
  });
});
