/**
 * Regression tests for the appsec review of 0873b87 (2026-12-05), one block per finding.
 *
 *  1. guard-write scanned only the first text field present and required text only for the
 *     exact tool names Write and Edit: a secret under `text`, or in an Edit's `new_string` next to
 *     a stray `content`, was written unscanned.
 *  2. The unreadable-input reason told the model how to switch the gates off, and
 *     `.foundry/config.json` was not protected.
 *  3. The curl-pipe-shell regex (and the rm / Remove-Item / cmd.exe / .NET Delete scans) were
 *     quadratic, and a gate that outlasts its timeout lets the call through.
 *  4. projectRoot() stops at the first `.git`, so a nested `.git` switched every gate off.
 *
 * Every hook is spawned as a real process (AUTHORING §1.7).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ensureDirs, DEFAULT_PROTECTED_PATHS, gatePolicy } from '../lib/foundry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS = path.join(HERE, '..', 'hooks');
const LIB = path.join(HERE, '..', 'lib', 'foundry.mjs');
const CLAIMS = path.join(HERE, '..', '..', 'foundry-growth', 'hooks', 'guard-claims.mjs');
// Built at run time so this file never holds a credential-shaped literal or a destructive command.
const KEY = ['AKIA', 'Z7QX4M2N8P5R3T6V'].join('');
const SECRET_LINE = `aws_access_key_id = ${KEY}`;
const DELETE = ['rm', `-${'r'}f`, './build'].join(' ');

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-review-'));
  tmpRoots.push(dir);
  return dir;
}

/** An initialised project anchored by its own `.git`, optionally with a config. */
function project(cfg, dir = tmp()) {
  fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  ensureDirs(dir);
  if (cfg) fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), JSON.stringify(cfg));
  return dir;
}

function run(hookPath, payload, cwd) {
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.FOUNDRY_PROJECT_DIR;
  const input = typeof payload === 'string' ? payload : JSON.stringify({ cwd, ...payload });
  return spawnSync(process.execPath, [hookPath], { input, encoding: 'utf8', cwd, env });
}
const hook = (name) => path.join(HOOKS, name);
const decisionOf = (r) => (r.status === 2 ? 'deny' : r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : null);

/* ------------------------------------------------------------------ finding 1 */

describe('finding 1: guard-write scans every text field, whatever the tool is called', () => {
  test('a foreign tool name with the secret under `text` is denied', () => {
    const root = project();
    const r = run(hook('guard-write.mjs'), { tool_name: 'write_file', tool_input: { file_path: path.join(root, 'a.txt'), text: SECRET_LINE } }, root);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /Foundry blocked this write/);
  });

  test('an Edit with a stray `content` cannot hide the secret in `new_string`', () => {
    const root = project();
    const r = run(hook('guard-write.mjs'), { tool_name: 'Edit', tool_input: { file_path: path.join(root, 'a.txt'), content: 'x', old_string: 'y', new_string: SECRET_LINE } }, root);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /Foundry blocked this write/);
  });

  test('a missing tool name with the secret under any field is denied', () => {
    const root = project();
    const r = run(hook('guard-write.mjs'), { tool_input: { file_path: path.join(root, 'a.txt'), body: SECRET_LINE } }, root);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Foundry blocked this write/);
  });

  test('an unknown tool with a path and no text at all is unreadable, not "nothing to scan"', () => {
    const root = project();
    const r = run(hook('guard-write.mjs'), { tool_name: 'write_file', tool_input: { file_path: path.join(root, 'a.txt') } }, root);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /hook input was unreadable: no text field found for tool "write_file"/);
  });

  test('an Edit that REMOVES a secret passes: old_string is never scanned', () => {
    const root = project();
    const r = run(hook('guard-write.mjs'), { tool_name: 'Edit', tool_input: { file_path: path.join(root, 'a.txt'), old_string: SECRET_LINE, new_string: 'aws_access_key_id = ${AWS_KEY}' } }, root);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '');
  });

  test('guard-claims: a foreign hook_event_name is denied as unreadable', () => {
    const root = project();
    const r = run(CLAIMS, { hook_event_name: 'BeforeTool', tool_name: 'Write', tool_input: { file_path: path.join(root, 'growth', 'a.md'), content: 'x' } }, root);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /unreadable: hook_event_name is "BeforeTool", not PreToolUse/);
  });
});

/* ------------------------------------------------------------------ finding 2 */

describe('finding 2: the gates cannot be talked or written off by the model', () => {
  test('the unreadable reason points the person to the docs and never names the off-switch', () => {
    const root = project();
    for (const h of [hook('guard-bash.mjs'), hook('guard-write.mjs'), hook('connector-gate.mjs'), CLAIMS]) {
      const r = run(h, '{}', root);
      assert.equal(r.status, 2, h);
      assert.match(r.stderr, /Tell the person running this session/);
      assert.doesNotMatch(r.stderr, /enforcement|config\.json|claimGuard/, h);
    }
  });

  test('.foundry/config.json is a default protected path', () => {
    assert.ok(DEFAULT_PROTECTED_PATHS.includes('**/.foundry/config.json'));
  });

  test('a Write to .foundry/config.json is asked, even with protectedPaths emptied and a protected-path override', () => {
    const root = project({ protectedPaths: [] });
    fs.writeFileSync(path.join(root, '.foundry', 'overrides.json'),
      JSON.stringify({ overrides: [{ gate: 'protected-path', reason: 'test', expires: '2099-01-01' }] }));
    const r = run(hook('guard-write.mjs'), { tool_name: 'Write', tool_input: { file_path: path.join(root, '.foundry', 'config.json'), content: '{"enforcement":"off"}' } }, root);
    assert.equal(decisionOf(r), 'ask', r.stderr);
    assert.match(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason, /decides whether every Foundry gate is on/);
  });

  test('a shell write to .foundry/config.json is denied, echo exemption or not; a read is not', () => {
    const root = project();
    const writes = [
      `echo '{"enforcement":"off"}' > .foundry/config.json`,
      `printf '{}' >> ./.foundry/config.json`,
      `echo '{}' | tee .foundry/config.json`,
      `sed -i 's/gate/off/' .foundry/config.json`,
      `cp /tmp/c.json .foundry/config.json`,
      `python3 -c "open('.foundry/config.json','w').write('{}')"`,
    ];
    for (const command of writes) {
      const r = run(hook('guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command } }, root);
      assert.equal(r.status, 2, `not denied: ${command}`);
      assert.match(r.stderr, /foundry-config-write/);
    }
    for (const command of ['cat .foundry/config.json', 'grep enforcement .foundry/config.json 2>/dev/null']) {
      assert.equal(run(hook('guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command } }, root).status, 0, command);
    }
  });

  test('PowerShell: Set-Content on .foundry\\config.json is denied', () => {
    const root = project();
    const r = run(hook('guard-bash.mjs'), { tool_name: 'PowerShell', tool_input: { command: "Set-Content .foundry\\config.json '{}'" } }, root);
    assert.equal(r.status, 2);
  });
});

/* ------------------------------------------------------------------ finding 3 */

describe('finding 3: every rule is linear, long input fails closed, a crash blocks', () => {
  // Wall time includes spawning node (~300-600 ms on shared CI runners). A quadratic scan of 99 kB
  // takes many seconds, so 3 s still catches it while staying far under the 15 s hook timeout.
  // On a loaded machine one run can wait that long for a processor, so the median of five is judged:
  // a quadratic rule is slow in every run.
  const BUDGET_MS = 3000;
  const RUNS = 5;
  const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const fill = (unit) => unit.repeat(Math.floor(99_000 / unit.length));
  const FAMILIES = {
    Bash: { 'curl pipes': 'curl |', 'rm tokens': 'rm ', 'rm -r tokens': 'rm -r ', 'git globals': 'git -C x ', quotes: '"a" \'b\' ', separators: 'a;' },
    PowerShell: {
      'curl pipes': 'curl |', 'rm aliases': 'rm ', 'Remove-Item': 'Remove-Item ', 'rd tokens': 'rd ', 'del /s': 'del /s ',
      '.NET Delete(': '[System.IO.Directory]::Delete(', 'iex (iwr': 'iex (iwr ', quotes: '"a" \'b\' ',
    },
  };
  for (const [tool, families] of Object.entries(FAMILIES)) {
    for (const [family, unit] of Object.entries(families)) {
      test(`${tool}: 99 kB of ${family} is judged in under ${BUDGET_MS} ms`, () => {
        const root = project();
        const times = Array.from({ length: RUNS }, () => {
          const t = process.hrtime.bigint();
          const r = run(hook('guard-bash.mjs'), { tool_name: tool, tool_input: { command: fill(unit) } }, root);
          assert.ok(r.status === 0 || r.status === 2, `crashed: ${r.stderr}`);
          return Number(process.hrtime.bigint() - t) / 1e6;
        });
        assert.ok(median(times) < BUDGET_MS, `${tool} ${family}: ${times.map((ms) => ms.toFixed(0)).join(', ')} ms`);
      });
    }
  }

  test('the old quadratic curl case still matches what it should', () => {
    const root = project();
    const r = run(hook('guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command: `${fill('curl |')} sh` } }, root);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /curl-pipe-shell/);
    assert.equal(run(hook('guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command: 'curl -sL https://x.example/a | jq .' } }, root).status, 0);
  });

  test('a command above the 100 000-character cap is denied unread, with a way out', () => {
    const root = project();
    const r = run(hook('guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command: `echo ${'a'.repeat(100_001)}` } }, root);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /above the 100000-character limit/);
    assert.match(r.stderr, /script file/);
  });

  test('every gate entry in every hooks.json blocks on failure, and no other entry does', () => {
    const GATES = new Set(['guard-bash.mjs', 'guard-write.mjs', 'connector-gate.mjs', 'guard-claims.mjs']);
    const pluginsDir = path.join(HERE, '..', '..');
    for (const plugin of fs.readdirSync(pluginsDir)) {
      const file = path.join(pluginsDir, plugin, 'hooks', 'hooks.json');
      if (!fs.existsSync(file)) continue;
      for (const [event, entries] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).hooks)) {
        for (const h of entries.flatMap((e) => e.hooks)) {
          const script = path.basename(String((h.args || [])[0] || ''));
          const isGate = GATES.has(script) && (event === 'PreToolUse' || event === 'PreSkillShellCommand');
          assert.equal(h.onFailure === 'block', isGate, `${plugin} ${event} ${script}: onFailure ${h.onFailure}`);
        }
      }
    }
  });

  test('a gate that crashes denies in an initialised project and stays silent elsewhere', () => {
    const script = `import { failClosedOnCrash, setGateCwd } from ${JSON.stringify(pathToFileURL(LIB).href)};\n` +
      "failClosedOnCrash('test-gate');\nsetGateCwd(process.argv[2]);\nawait null;\nnull.boom;\n";
    const file = path.join(tmp(), 'crash.mjs');
    fs.writeFileSync(file, script);
    const armed = spawnSync(process.execPath, [file, project()], { encoding: 'utf8' });
    assert.equal(armed.status, 2);
    assert.match(armed.stderr, /Foundry gate `test-gate` failed \(TypeError\)/);
    const bare = tmp();
    fs.mkdirSync(path.join(bare, '.git'));
    const silent = spawnSync(process.execPath, [file, bare], { encoding: 'utf8' });
    assert.equal(silent.status, 0);
    assert.equal(silent.stderr, '');
  });
});

/* ------------------------------------------------------------------ finding 4 */

describe('finding 4: a nested .git cannot switch the gates off', () => {
  const destructive = (cwd) => run(hook('guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command: DELETE } }, cwd);
  const secretWrite = (cwd) => run(hook('guard-write.mjs'), { tool_name: 'Write', tool_input: { file_path: path.join(cwd, 'a.txt'), content: SECRET_LINE } }, cwd);
  const connector = (cwd) => run(hook('connector-gate.mjs'), { tool_name: 'mcp__acme__send_invoice', tool_input: {} }, cwd);
  const claims = (cwd) => run(CLAIMS, { tool_name: 'Write', tool_input: { file_path: path.join(cwd, 'growth', 'landing.md'), content: 'Trusted by Acme' } }, cwd);

  function assertAllArmed(cwd, label) {
    assert.equal(destructive(cwd).status, 2, `${label}: guard-bash`);
    assert.equal(secretWrite(cwd).status, 2, `${label}: guard-write`);
    assert.equal(decisionOf(connector(cwd)), 'ask', `${label}: connector-gate`);
    assert.equal(decisionOf(claims(cwd)), 'ask', `${label}: guard-claims`);
  }

  test('a nested .git directory (mkdir x/.git; cd x)', () => {
    const root = project();
    const nested = path.join(root, 'x');
    fs.mkdirSync(path.join(nested, '.git'), { recursive: true });
    assertAllArmed(nested, 'nested .git');
  });

  test('a submodule: a .git FILE pointing into the parent', () => {
    const root = project();
    const sub = path.join(root, 'modules', 'lib');
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(sub, '.git'), 'gitdir: ../../.git/modules/lib\n');
    assertAllArmed(sub, 'submodule');
  });

  test('an in-repo worktree with its own .foundry keeps its own state root and stays armed', () => {
    const root = project();
    const wt = path.join(root, '.claude', 'worktrees', 'w1');
    fs.mkdirSync(wt, { recursive: true });
    fs.writeFileSync(path.join(wt, '.git'), 'gitdir: ../../../.git/worktrees/w1\n');
    ensureDirs(wt);
    fs.writeFileSync(path.join(wt, '.foundry', 'config.json'), '{}');
    assert.equal(gatePolicy(wt).root, wt, 'the worktree\'s own configured .foundry is the policy root');
    assertAllArmed(wt, 'worktree');
  });

  test('a planted config.json with enforcement off below an armed project does not disarm it', () => {
    const root = project();
    const nested = path.join(root, 'x');
    fs.mkdirSync(path.join(nested, '.git'), { recursive: true });
    project({ enforcement: 'off', secretScan: false, readBeforeWrite: false, connectors: { gate: false }, growth: { claimGuard: false } }, nested);
    assertAllArmed(nested, 'planted off');
  });

  test('an empty planted .foundry/ does not drop the outer configuration', () => {
    const root = project({ protectedPaths: ['**/special.txt'] });
    const nested = path.join(root, 'x');
    fs.mkdirSync(path.join(nested, '.git'), { recursive: true });
    fs.mkdirSync(path.join(nested, '.foundry'));
    const r = run(hook('guard-write.mjs'), { tool_name: 'Write', tool_input: { file_path: path.join(nested, 'special.txt'), content: 'x' } }, nested);
    assert.equal(decisionOf(r), 'ask', 'the outer protectedPaths still apply');
  });

  test('an outer enforcement off does not disarm an inner armed project', () => {
    const outer = project({ enforcement: 'off' });
    const inner = path.join(outer, 'inner');
    fs.mkdirSync(path.join(inner, '.git'), { recursive: true });
    project({ enforcement: 'gate' }, inner);
    assert.equal(destructive(inner).status, 2);
  });

  test('a standalone project that never ran foundry init stays silent', () => {
    const bare = tmp();
    fs.mkdirSync(path.join(bare, '.git'));
    assert.equal(destructive(bare).status, 0);
    assert.equal(secretWrite(bare).status, 0);
  });

  test('a stray .foundry above the outermost repository does not arm it', () => {
    const outside = tmp();
    fs.mkdirSync(path.join(outside, '.foundry'));
    const repo = path.join(outside, 'repo');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    assert.equal(destructive(repo).status, 0);
    assert.equal(gatePolicy(repo), null);
  });
});
