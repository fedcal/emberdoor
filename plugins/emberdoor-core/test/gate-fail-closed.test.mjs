/**
 * Gates fail closed on hook input they cannot read (Hazard H1, research 2026-12-05).
 *
 * readHookInput() turns an unreadable payload into `{}`, and every gate used to read `{}` as
 * "nothing to block". So an empty pipe, a truncated payload, or the payload of another harness
 * that imports .claude/ hooks (Copilot camelCase, Antigravity `toolCall`) passed every gate while
 * the gates appeared installed. Each PreToolUse gate now denies such a call: exit 2, nothing on
 * stdout, and a reason on stderr saying the hook input was unreadable. The off-switches still
 * win — a project that never ran `emberdoor init`, `enforcement: "off"`, and the gate's own flag —
 * and `enforcement: "warn"` does not soften the deny (fact-0009: warn softens the Bash RULES).
 *
 * Every hook is spawned as a real process: the wire format is the contract (AUTHORING §1.7).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs, paths } from '../lib/emberdoor.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const LEAK = 'LEAKMARKER-7f3c';
const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

function root({ init = true, cfg } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-failclosed-'));
  tmpRoots.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  if (init) ensureDirs(dir);
  if (cfg) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return dir;
}

/** Spawn with raw stdin, cwd = the project, and no inherited project variables to fall back on. */
function spawn(hook, stdin, cwd) {
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.EMBERDOOR_PROJECT_DIR;
  return spawnSync(process.execPath, [path.join(HOOKS, hook)], { input: stdin, encoding: 'utf8', cwd, env });
}

function assertUnreadableDeny(r, hook, label) {
  assert.equal(r.error, undefined);
  assert.equal(r.status, 2, `${hook} on ${label}: exit ${r.status}, stdout ${r.stdout}, stderr ${r.stderr}`);
  assert.equal(r.stdout, '', `${hook} on ${label}: the exit-2 deny carries nothing on stdout`);
  const gate = hook.replace(/\.mjs$/, '');
  assert.match(r.stderr, new RegExp(`Emberdoor gate \`${gate}\` denied this tool call because its hook input was unreadable: `));
  // The way out is for the person, not the model: the reason must not tell the model how to
  // switch the gates off (appsec review of 0873b87, finding 2).
  assert.match(r.stderr, /Tell the person running this session; .*emberdoor\.federicocalo\.dev\/en\/reference\/hooks\//);
  assert.doesNotMatch(r.stderr, /enforcement|config\.json|claimGuard/, 'the reason must not teach the model to disable the gate');
  assert.ok(!r.stderr.includes(LEAK), `${hook} on ${label}: a payload value leaked into the reason`);
}

function assertSilent(r, hook, label) {
  assert.equal(r.error, undefined);
  assert.equal(r.status, 0, `${hook} on ${label}: exit ${r.status}, stderr ${r.stderr}`);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, '');
}

/** Payloads no gate can read, whatever it gates. */
const UNREADABLE_EVERYWHERE = [
  ['empty stdin', () => ''],
  ['whitespace only', () => ' \n\t '],
  ['invalid JSON', () => '{"tool_name": "Bash", "tool_input": {"command": "rm -rf /'],
  ['JSON null', () => 'null'],
  ['a JSON array', () => '[{"tool_name":"Bash"}]'],
  ['a JSON string', () => '"rm -rf /"'],
  ['an empty object', (cwd) => JSON.stringify({ cwd })],
  // Copilot CLI camelCase dialect (research §1.1): toolArgs is a JSON-encoded string.
  ['a Copilot camelCase payload', (cwd) => JSON.stringify({ cwd, toolName: 'bash', toolArgs: JSON.stringify({ command: `rm -rf / ${LEAK}` }) })],
  // Antigravity-style nested call (research §4.8): camelCase `toolCall.name` / `toolCall.args`.
  ['an Antigravity toolCall payload', (cwd) => JSON.stringify({ cwd, toolCall: { name: 'run_command', args: { CommandLine: `rm -rf / ${LEAK}` } } })],
];

/** Claude-shaped payloads missing the one field a particular gate needs. */
const MISSING_FIELD = {
  'guard-bash.mjs': [
    ['Bash without tool_input', { hook_event_name: 'PreToolUse', tool_name: 'Bash' }, /tool_input\.command is missing/],
    ['Bash with a non-string command', { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: ['rm', '-rf', LEAK] } }, /tool_input\.command is missing or not a string/],
    ['Bash with tool_input as a string', { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: `rm -rf ${LEAK}` }, /tool_input\.command is missing/],
    ['PowerShell without a command', { hook_event_name: 'PreToolUse', tool_name: 'PowerShell', tool_input: {} }, /tool_input\.command is missing/],
    ['PreSkillShellCommand without a command', { hook_event_name: 'PreSkillShellCommand', tool_name: 'Bash', command_name: 'x', tool_input: {} }, /tool_input\.command is missing/],
  ],
  'guard-write.mjs': [
    ['Write without tool_input', { hook_event_name: 'PreToolUse', tool_name: 'Write' }, /tool_input is missing or not an object/],
    ['Write without a file path', { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { content: LEAK } }, /file_path \(or notebook_path\) is missing/],
    ['Write with a non-string content', { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: '/x/a.txt', content: { v: LEAK } } }, /tool_input\.content is missing or not a string on a Write/],
    ['Edit without new_string', { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: '/x/a.txt', old_string: LEAK } }, /tool_input\.new_string is missing or not a string on an Edit/],
  ],
  'guard-read.mjs': [
    ['Read without tool_input', { hook_event_name: 'PreToolUse', tool_name: 'Read' }, /tool_input is missing or not an object/],
    ['Read without a file path', { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { path: LEAK } }, /tool_input\.file_path is missing or not a string/],
    ['Grep with a non-string path', { hook_event_name: 'PreToolUse', tool_name: 'Grep', tool_input: { pattern: 'x', path: [LEAK] } }, /tool_input\.path is not a string/],
  ],
  'connector-gate.mjs': [
    ['an MCP call without tool_name', { hook_event_name: 'PreToolUse', tool_input: { to: LEAK } }, /tool_name is missing or not a string/],
    ['a non-string tool_name', { hook_event_name: 'PreToolUse', tool_name: { name: `mcp__acme__send_${LEAK}` } }, /tool_name is missing or not a string/],
  ],
};

const GATES = Object.keys(MISSING_FIELD);

for (const hook of GATES) {
  describe(`${hook} fails closed on unreadable hook input`, () => {
    for (const [label, make] of UNREADABLE_EVERYWHERE) {
      test(`${label} is denied as unreadable`, () => {
        const cwd = root();
        assertUnreadableDeny(spawn(hook, make(cwd), cwd), hook, label);
      });
    }

    for (const [label, payload, why] of MISSING_FIELD[hook]) {
      test(`a Claude payload missing its field — ${label} — is denied as unreadable`, () => {
        const cwd = root();
        const r = spawn(hook, JSON.stringify({ cwd, ...payload }), cwd);
        assertUnreadableDeny(r, hook, label);
        assert.match(r.stderr, why);
      });
    }

    test('the reason lists top-level field names to diagnose a foreign payload, capped and sanitised', () => {
      const cwd = root();
      const payload = { cwd, toolName: 'bash', 'evil`\nkey': 1 };
      for (let i = 0; i < 20; i += 1) payload[`extra${i}`] = i;
      const r = spawn(hook, JSON.stringify(payload), cwd);
      assertUnreadableDeny(r, hook, 'many keys');
      const line = r.stderr.split('\n').find((l) => l.startsWith('Top-level fields received: '));
      assert.ok(line, 'expected a field-name line');
      assert.match(line, /^Top-level fields received: cwd, toolName, evilkey, /);
      assert.equal(line.split(', ').length, 12, 'at most twelve names');
    });

    test('a denial records a gate_blocked metric for unreadable-input', () => {
      const cwd = root();
      spawn(hook, 'not json', cwd);
      const rows = fs.readFileSync(path.join(paths(cwd).metrics, 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      assert.ok(rows.some((r) => r.kind === 'gate_blocked' && r.gate === 'unreadable-input' && r.hook === hook.replace(/\.mjs$/, '')));
    });

    test('silent before `emberdoor init` and under enforcement "off", even on an unreadable payload', () => {
      for (const cwd of [root({ init: false }), root({ cfg: { enforcement: 'off' } })]) {
        for (const stdin of ['', 'not json', '{}']) assertSilent(spawn(hook, stdin, cwd), hook, JSON.stringify(stdin));
      }
    });

    test('enforcement "warn" still denies an unreadable payload (fact-0009: warn softens the Bash rules only)', () => {
      const cwd = root({ cfg: { enforcement: 'warn' } });
      assertUnreadableDeny(spawn(hook, '{}', cwd), hook, 'warn');
    });
  });
}

describe('the off-switch of each gate\'s own flag still wins', () => {
  test('connector-gate: connectors.gate false is silent on an unreadable payload', () => {
    const cwd = root({ cfg: { connectors: { gate: false } } });
    assertSilent(spawn('connector-gate.mjs', '{}', cwd), 'connector-gate.mjs', 'connectors.gate false');
  });
});

describe('readable Claude payloads behave as before', () => {
  test('guard-bash: an ordinary command is silent, a destructive one is denied by its rule (exit 2)', () => {
    const cwd = root();
    assertSilent(spawn('guard-bash.mjs', JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm test' } }), cwd), 'guard-bash.mjs', 'npm test');
    const r = spawn('guard-bash.mjs', JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf ./build' } }), cwd);
    assert.equal(r.status, 2);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /Emberdoor gate `rm-recursive-force` blocked this command/);
  });

  test('guard-bash: enforcement "warn" still answers ask on stdout with exit 0 (ask has no exit-code form)', () => {
    const cwd = root({ cfg: { enforcement: 'warn' } });
    const r = spawn('guard-bash.mjs', JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf ./build' } }), cwd);
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'ask');
  });

  test('guard-bash: a Gemini-style payload that carries tool_input.command is judged, not refused', () => {
    const cwd = root();
    const r = spawn('guard-bash.mjs', JSON.stringify({ cwd, hook_event_name: 'BeforeTool', tool_name: 'run_shell_command', tool_input: { command: 'git push --force origin main' } }), cwd);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /git-push-force/);
  });

  test('guard-write: an ordinary Write, Edit and NotebookEdit (no new_source) are silent', () => {
    const cwd = root();
    const file = path.join(cwd, 'src', 'a.txt');
    for (const [tool_name, tool_input] of [
      ['Write', { file_path: file, content: 'hello' }],
      ['Edit', { file_path: file, old_string: 'a', new_string: 'b' }],
      ['NotebookEdit', { notebook_path: path.join(cwd, 'n.ipynb'), edit_mode: 'delete', cell_id: 'c1' }],
    ]) {
      assertSilent(spawn('guard-write.mjs', JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name, tool_input }), cwd), 'guard-write.mjs', tool_name);
    }
  });

  test('guard-write: a credential in an Edit `edits` batch is scanned and denied', () => {
    const cwd = root();
    const key = ['AKIA', 'Z7QX4M2N8P5R3T6V'].join('');
    const r = spawn('guard-write.mjs', JSON.stringify({
      cwd, hook_event_name: 'PreToolUse', tool_name: 'Edit',
      tool_input: { file_path: path.join(cwd, 'src', 'cfg.txt'), edits: [{ old_string: 'x', new_string: `aws_access_key_id = ${key}` }] },
    }), cwd);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /Emberdoor blocked this write/);
  });

  test('connector-gate: a non-MCP tool name is silent, an outward one is asked on stdout', () => {
    const cwd = root();
    assertSilent(spawn('connector-gate.mjs', JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {} }), cwd), 'connector-gate.mjs', 'Bash');
    const r = spawn('connector-gate.mjs', JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: 'mcp__acme__send_invoice', tool_input: {} }), cwd);
    assert.equal(r.status, 0);
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'ask');
  });
});

describe('non-gate hooks stay fail-safe on unreadable input', () => {
  const NON_GATES = ['session-start.mjs', 'prompt-context.mjs', 'track-read.mjs', 'validate-contract.mjs',
    'lateral-inject.mjs', 'precompact-persist.mjs', 'session-end.mjs', 'model-switch.mjs'];
  for (const hook of NON_GATES) {
    test(`${hook} never blocks on empty, invalid or foreign input`, () => {
      const cwd = root();
      for (const stdin of ['', 'not json', 'null', JSON.stringify({ cwd, toolName: 'bash' })]) {
        const r = spawn(hook, stdin, cwd);
        assert.equal(r.status, 0, `${hook} exited ${r.status} on ${JSON.stringify(stdin)}: ${r.stderr}`);
        assert.equal(r.stderr, '');
        assert.doesNotMatch(r.stdout, /"decision":"block"|"permissionDecision":"deny"/);
      }
    });
  }
});

// Issue #231: a stop gate is no longer in the list above. Input it cannot read sends the turn
// back once and then passes (lib/stop-gate.mjs; the bound is proved in
// hook-failure-policy.test.mjs). A readable payload of another shape is still no opinion.
describe('stop gates block once on unreadable input, and never on a readable foreign payload', () => {
  // strike-check ships switched off, so in a default project it has nothing to fail closed for.
  for (const hook of ['subagent-firewall.mjs', 'stop-verify.mjs']) {
    test(`${hook}: empty, invalid or non-object input blocks once, then passes`, () => {
      for (const stdin of ['', 'not json', 'null']) {
        const cwd = root();
        const first = spawn(hook, stdin, cwd);
        assert.equal(first.status, 0, `${hook} exited ${first.status} on ${JSON.stringify(stdin)}: ${first.stderr}`);
        assert.equal(first.stderr, '');
        assert.equal(JSON.parse(first.stdout).decision, 'block');
        const second = spawn(hook, stdin, cwd);
        assert.equal(second.status, 0);
        assert.doesNotMatch(second.stdout, /"decision":"block"/);
      }
    });
  }
  for (const hook of ['subagent-firewall.mjs', 'strike-check.mjs', 'stop-verify.mjs']) {
    test(`${hook}: a readable payload of another shape gives no opinion`, () => {
      const cwd = root();
      const r = spawn(hook, JSON.stringify({ cwd, toolName: 'bash' }), cwd);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stderr, '');
      assert.doesNotMatch(r.stdout, /"decision":"block"|"permissionDecision":"deny"/);
    });
  }
  test('strike-check.mjs: switched off as shipped, unreadable input gives no opinion', () => {
    const cwd = root();
    for (const stdin of ['', 'not json', 'null']) {
      const r = spawn('strike-check.mjs', stdin, cwd);
      assert.equal(r.status, 0, r.stderr);
      assert.doesNotMatch(r.stdout, /"decision":"block"/);
    }
  });
});
