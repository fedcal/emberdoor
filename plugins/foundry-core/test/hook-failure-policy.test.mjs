/**
 * Every hook's declared failure policy, proved against the real script (ROADMAP M95).
 *
 * `data/hook-registry.json` declares, per hook, what a crash and an unreadable payload do:
 * `deny` (the call is blocked: exit 2, the reason on stderr, nothing on stdout) or `no-opinion`
 * (nothing that blocks, asks or sends a turn back). A declaration nothing checks is
 * documentation, so each hook of each plugin gets its own tests here, and the hook is spawned as
 * the process Claude Code starts (AUTHORING.md section 1.7).
 *
 * The classes and what they must declare:
 *  - `gate`      PreToolUse and PreSkillShellCommand: a crash and unreadable input DENY;
 *  - `stop-gate` Stop and SubagentStop: they can send a turn back, but give no opinion when they
 *                cannot read their input (lib/foundry.mjs, readHookInput);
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
    const expected = hook.class === 'gate' ? 'deny' : 'no-opinion';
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
        const r = spawnHook(file, stdin, project());
        if (hook.failure.unreadableInput === 'deny') assertDeny(r, `${name} on ${label}`);
        else assertNoOpinion(r, `${name} on ${label}`);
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
        const r = spawnHook(file, JSON.stringify(payload), project(), ['--import', CRASH_PRELOAD]);
        if (hook.failure.crash === 'deny') {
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
