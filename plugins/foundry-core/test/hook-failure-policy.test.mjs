/**
 * Every hook's declared failure policy, proved against the real script (ROADMAP M95).
 *
 * `data/hook-registry.json` declares, per hook, what a crash and an unreadable payload do:
 * `deny` (the call is blocked: exit 2, the reason on stderr, nothing on stdout), `block-once`
 * (the turn is sent back once, and the next failure passes) or `no-opinion` (nothing that
 * blocks, asks or sends a turn back). A declaration nothing checks is
 * documentation, so each hook of each plugin gets its own tests here, and the hook is spawned as
 * the process Claude Code starts (AUTHORING.md section 1.7).
 *
 * The classes and what they must declare:
 *  - `gate`      PreToolUse and PreSkillShellCommand: a crash and unreadable input DENY;
 *  - `stop-gate` Stop and SubagentStop: a crash and unreadable input BLOCK ONCE, then pass
 *                (lib/stop-gate.mjs, issue #231); the last section proves they cannot loop;
 *  - `context`, `record`: never an opinion.
 * A crash is induced by `fixtures/crash-preload.mjs`.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ensureDirs } from '../lib/foundry.mjs';
import { loadHookRegistry } from '../lib/hook-registry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const CRASH_PRELOAD = pathToFileURL(path.join(HERE, 'fixtures', 'crash-preload.mjs')).href;

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

/** An initialised project in which every switch of every hook is on. */
function project() {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-policy-')));
  tmpRoots.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), JSON.stringify({
    enforcement: 'gate', lateral: { enabled: true }, lateralStrike: 'block', verifyOnStop: true,
    growth: { claimGuard: true }, business: { actionLedger: true },
  }));
  return dir;
}

function spawnHook(script, stdin, cwd, nodeArgs = []) {
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.FOUNDRY_PROJECT_DIR;
  return spawnSync(process.execPath, [...nodeArgs, script], { input: stdin, encoding: 'utf8', cwd, env, timeout: 30_000 });
}

/** Does the output block the call, ask about it, or send the turn back? */
function opinionOf(r) {
  if (r.status === 2) return 'deny';
  const out = String(r.stdout || '').trim();
  if (!out.startsWith('{')) return 'none';
  let parsed;
  try { parsed = JSON.parse(out); } catch { return 'none'; }
  const decision = parsed?.hookSpecificOutput?.permissionDecision;
  if (decision === 'deny' || decision === 'ask') return decision;
  if (parsed?.decision === 'block') return 'block';
  return 'none';
}

function assertDeny(r, label) {
  assert.equal(r.error, undefined);
  assert.equal(r.status, 2, `${label}: expected an exit-2 deny, got exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
  assert.equal(r.stdout, '', `${label}: an exit-2 deny carries nothing on stdout`);
  assert.ok(String(r.stderr).trim(), `${label}: an exit-2 deny carries its reason on stderr`);
}

function assertNoOpinion(r, label) {
  assert.equal(r.error, undefined);
  assert.equal(opinionOf(r), 'none', `${label}: expected no opinion, got exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
}

function assertBlockOnce(r, label) {
  assert.equal(r.error, undefined);
  assert.equal(opinionOf(r), 'block', `${label}: expected the turn sent back, got exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
  assert.match(JSON.parse(r.stdout).reason, /could not check this turn/);
  assert.doesNotMatch(`${r.stdout}${r.stderr}`, /induced crash/, 'the message of the error can carry payload text and must not reach the reason');
}

const POLICY_OF_CLASS = { gate: 'deny', 'stop-gate': 'block-once' };

const loaded = loadHookRegistry({ pluginsDir: PLUGINS });
const byScript = new Map();
for (const reg of loaded.registrations) {
  const file = path.join(PLUGINS, reg.plugin, 'hooks', reg.script);
  if (!byScript.has(file)) byScript.set(file, { ...reg, events: [] });
  byScript.get(file).events.push(reg.event);
}

test('the registry loads clean, so every hook below is a registered one', () => {
  assert.deepEqual({ unregistered: loaded.unregistered, stale: loaded.stale, invalid: loaded.invalid, unreadable: loaded.unreadable },
    { unregistered: [], stale: [], invalid: [], unreadable: [] });
  assert.ok(byScript.size >= 16, `expected at least 16 hook scripts, found ${byScript.size}`);
});

test('a class declares the failure policy that class must have', () => {
  for (const hook of byScript.values()) {
    const expected = POLICY_OF_CLASS[hook.class] ?? 'no-opinion';
    assert.deepEqual(hook.failure, { crash: expected, unreadableInput: expected }, `${hook.plugin}/${hook.script} (${hook.class})`);
  }
});

test('a hook hooks.json marks onFailure "block" is declared a gate, and only a gate is', () => {
  for (const reg of loaded.registrations) {
    assert.equal(reg.onFailure === 'block', reg.class === 'gate', `${reg.plugin}/${reg.script} on ${reg.event}: onFailure ${reg.onFailure}, class ${reg.class}`);
  }
});

for (const [file, hook] of byScript) {
  const name = `${hook.plugin}/${hook.script}`;
  describe(`${name} (${hook.class}): crash ${hook.failure.crash}, unreadable input ${hook.failure.unreadableInput}`, () => {
    for (const [label, stdin] of [['invalid JSON', '{"tool_name": "Bash", "tool_input": {'], ['empty stdin', ''], ['a JSON array', '[1]']]) {
      test(`unreadable input (${label}) gives ${hook.failure.unreadableInput}`, () => {
        const dir = project();
        const r = spawnHook(file, stdin, dir);
        if (hook.failure.unreadableInput === 'deny') assertDeny(r, `${name} on ${label}`);
        else if (hook.failure.unreadableInput === 'block-once') {
          assertBlockOnce(r, `${name} on ${label}`);
          assertNoOpinion(spawnHook(file, stdin, dir), `${name} on ${label}, the next time`);
        } else assertNoOpinion(r, `${name} on ${label}`);
      });
    }

    for (const event of [...new Set(hook.events)]) {
      test(`a crash on ${event} gives ${hook.failure.crash}`, () => {
        // A payload each hook gets past its first checks with, and no `cwd`: the preload throws
        // when the hook reads it.
        const payload = {
          hook_event_name: event, tool_name: 'Write', session_id: 'policy-test',
          tool_input: { file_path: 'notes.md', content: 'x', command: 'echo x' },
          last_assistant_message: 'All tests pass and the work is complete.', agent_type: 'solution-architect',
          prompt: 'what did we decide about the database schema', trigger: 'auto',
        };
        const dir = project();
        const r = spawnHook(file, JSON.stringify(payload), dir, ['--import', CRASH_PRELOAD]);
        if (hook.failure.crash === 'block-once') {
          assertBlockOnce(r, `${name} crashing on ${event}`);
          assertNoOpinion(spawnHook(file, JSON.stringify(payload), dir, ['--import', CRASH_PRELOAD]), `${name} crashing on ${event}, the next time`);
        } else if (hook.failure.crash === 'deny') {
          assertDeny(r, `${name} crashing on ${event}`);
          assert.doesNotMatch(r.stderr, /induced crash/, 'the message of the error can carry payload text and must not reach the reason');
        } else {
          assert.notEqual(r.status, 2, `${name} crashing on ${event}: a hook that is not a gate must never deny\nstderr: ${r.stderr}`);
          assertNoOpinion(r, `${name} crashing on ${event}`);
        }
      });
    }
  });
}

/**
 * Issue #231: a stop gate that fails blocks once and then passes. The property that matters is
 * the bound: whatever the cause and however often it repeats, the same gate never blocks twice
 * in a row in a project, so it cannot hold a session in a loop.
 */
describe('a stop gate blocks once on a failure and can never loop (#231)', () => {
  const stopGates = [...byScript].filter(([, hook]) => hook.class === 'stop-gate');
  const RUNS = 12;
  const payload = (extra = {}) => JSON.stringify({
    hook_event_name: 'Stop', session_id: 'loop-test', agent_type: 'solution-architect',
    last_assistant_message: 'All tests pass and the work is complete.', ...extra,
  });
  const CAUSES = [
    ['unreadable input', 'unreadable-input', '{"last_assistant_message": "All te', []],
    ['a crash', 'crash', payload(), ['--import', CRASH_PRELOAD]],
  ];
  const metricsOf = (dir, id) => {
    const folder = path.join(dir, '.foundry', 'metrics');
    if (!fs.existsSync(folder)) return [];
    return fs.readdirSync(folder).filter((f) => f.endsWith('.jsonl'))
      .flatMap((f) => fs.readFileSync(path.join(folder, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)))
      .filter((e) => e.kind === 'gate_could_not_measure' && e.gate === id);
  };
  const setConfig = (dir, cfg) => fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), JSON.stringify(cfg));

  test('the three kernel stop gates are covered', () => {
    assert.deepEqual(stopGates.map(([, h]) => h.id).sort(), ['stop-verify', 'strike-check', 'subagent-firewall']);
  });

  for (const [file, hook] of stopGates) {
    for (const [label, cause, stdin, nodeArgs] of CAUSES) {
      test(`${hook.script}: ${RUNS} failures in a row (${label}) alternate block and pass, never two blocks together`, () => {
        const dir = project();
        const seen = [];
        for (let i = 0; i < RUNS; i += 1) seen.push(opinionOf(spawnHook(file, stdin, dir, nodeArgs)));
        assert.deepEqual(seen, Array.from({ length: RUNS }, (_, i) => (i % 2 === 0 ? 'block' : 'none')));
        const recorded = metricsOf(dir, hook.id);
        assert.equal(recorded.length, RUNS, 'every failure is recorded, blocked or passed');
        assert.deepEqual(recorded.map((e) => e.outcome), Array.from({ length: RUNS }, (_, i) => (i % 2 === 0 ? 'blocked-once' : 'passed')));
        assert.ok(recorded.every((e) => e.cause === cause));
      });
    }

    test(`${hook.script}: the two causes share one bound, so mixing them never blocks twice in a row either`, () => {
      const dir = project();
      const seen = [];
      for (let i = 0; i < RUNS; i += 1) { const [, , stdin, nodeArgs] = CAUSES[(i >> 1) % 2 === 0 ? i % 2 : 1 - (i % 2)]; seen.push(opinionOf(spawnHook(file, stdin, dir, nodeArgs))); }
      for (let i = 1; i < seen.length; i += 1) assert.ok(!(seen[i] === 'block' && seen[i - 1] === 'block'), `two blocks in a row at ${i}: ${seen.join(',')}`);
      assert.equal(seen.filter((o) => o === 'block').length, RUNS / 2);
    });

    test(`${hook.script}: a crash on a continuation the runtime marks stop_hook_active never blocks`, () => {
      const dir = project();
      for (let i = 0; i < 6; i += 1) assertNoOpinion(spawnHook(file, payload({ stop_hook_active: true }), dir, ['--import', CRASH_PRELOAD]), `${hook.script} run ${i}`);
      assert.ok(!fs.existsSync(path.join(dir, '.foundry', 'scratch', `stop-gate-${hook.id}.blocked`)), 'no marker is left behind');
    });

    test(`${hook.script}: when the marker cannot be created the gate passes every time`, () => {
      const dir = project();
      const scratch = path.join(dir, '.foundry', 'scratch');
      fs.rmSync(scratch, { recursive: true, force: true });
      fs.writeFileSync(scratch, 'a file where the directory should be');
      for (const [label, , stdin, nodeArgs] of CAUSES) {
        for (let i = 0; i < 4; i += 1) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), `${hook.script}, ${label}, run ${i}`);
      }
      assert.ok(metricsOf(dir, hook.id).every((e) => e.outcome === 'passed'));
    });

    test(`${hook.script}: a project that never ran foundry init is not blocked, and nothing is written in it`, () => {
      const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-policy-bare-')));
      tmpRoots.push(dir);
      fs.mkdirSync(path.join(dir, '.git'));
      for (const [label, , stdin, nodeArgs] of CAUSES) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), `${hook.script}, ${label}`);
      assert.deepEqual(fs.readdirSync(dir), ['.git']);
    });

    test(`${hook.script}: switched off, a failure gives no opinion`, () => {
      const dir = project();
      setConfig(dir, { enforcement: 'off', verifyOnStop: false, lateralStrike: 'off', lateral: { enabled: false } });
      for (const [label, , stdin, nodeArgs] of CAUSES) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), `${hook.script}, ${label}`);
      assert.deepEqual(metricsOf(dir, hook.id), []);
    });
  }

  test('strike-check in warn mode cannot block, so its failure does not block either', () => {
    const [file] = stopGates.find(([, h]) => h.id === 'strike-check');
    const dir = project();
    setConfig(dir, { enforcement: 'gate', lateral: { enabled: true }, lateralStrike: 'warn' });
    for (const [label, , stdin, nodeArgs] of CAUSES) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), label);
  });
});
