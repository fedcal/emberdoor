/**
 * Every hook's stdin deadline and payload cap (ROADMAP M95, REQ-ECCP-004).
 *
 * A hook used to read stdin until it closed, with no limit on time or size: a caller that never
 * closed the pipe held the hook until Claude Code's own timeout killed it, and a gate that is
 * killed lets the call through. Each hook now declares `stdin: { idleMs, maxBytes, onLimit }` in
 * `data/hook-registry.json` and stops reading at either limit. What happens then is the declared
 * policy: a gate denies (exit 2, the reason on stderr), every other hook gives no opinion.
 *
 * Each hook of each plugin is spawned as a real process, with a pipe that is never closed and
 * with a payload one byte over its cap.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { loadHookRegistry } from '../lib/hook-registry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
// Process start on a loaded CI runner is not part of the deadline; the hard limit is what proves
// the hook returned by itself instead of being killed.
const START_SLACK_MS = 6000;
const HARD_LIMIT_MS = 20_000;

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

function project() {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-stdin-')));
  tmpRoots.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({
    enforcement: 'gate', lateral: { enabled: true }, lateralStrike: 'block', growth: { claimGuard: true }, business: { actionLedger: true },
  }));
  return dir;
}

/** Run a hook, feeding stdin with `feed(stdin)`; resolves with how it ended and how long it took. */
function run(file, feed) {
  return new Promise((resolve) => {
    const env = { ...process.env };
    delete env.CLAUDE_PROJECT_DIR;
    delete env.EMBERDOOR_PROJECT_DIR;
    const started = Date.now();
    const child = spawn(process.execPath, [file], { cwd: project(), env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    // The hook stops reading at its limit, so the rest of a write fails with EPIPE: expected.
    child.stdin.on('error', () => {});
    const killer = setTimeout(() => child.kill('SIGKILL'), HARD_LIMIT_MS);
    child.on('close', (status, signal) => {
      clearTimeout(killer);
      resolve({ status, signal, stdout, stderr, ms: Date.now() - started });
    });
    feed(child.stdin);
  });
}

function opinionOf(r) {
  if (r.status === 2) return 'deny';
  const out = String(r.stdout || '').trim();
  if (!out.startsWith('{')) return 'none';
  let parsed;
  try { parsed = JSON.parse(out); } catch { return 'none'; }
  const decision = parsed?.hookSpecificOutput?.permissionDecision;
  if (decision === 'deny' || decision === 'ask') return decision;
  return parsed?.decision === 'block' ? 'block' : 'none';
}

function assertPolicy(r, hook, label, reason) {
  assert.equal(r.signal, null, `${label}: the hook did not return by itself and was killed after ${HARD_LIMIT_MS} ms`);
  if (hook.stdin.onLimit === 'deny') {
    assert.equal(r.status, 2, `${label}: expected an exit-2 deny, got exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, reason, label);
  } else {
    assert.notEqual(r.status, 2, `${label}: a hook that is not a gate must never deny\nstderr: ${r.stderr}`);
    assert.equal(opinionOf(r), 'none', `${label}: expected no opinion\nstdout: ${r.stdout}`);
  }
}

const loaded = loadHookRegistry({ pluginsDir: PLUGINS });
const hooks = new Map();
for (const reg of loaded.registrations) hooks.set(path.join(PLUGINS, reg.plugin, 'hooks', reg.script), reg);

describe('stdin limits: what the registry declares', () => {
  test('every hook declares an idle deadline, a payload cap and what happens at the limit', () => {
    for (const reg of loaded.registrations) {
      assert.ok(reg.stdin, `${reg.plugin}/${reg.script} declares no "stdin" limits`);
      assert.equal(reg.stdin.onLimit, reg.class === 'gate' ? 'deny' : 'no-opinion', `${reg.plugin}/${reg.script}: a gate never lets the call through at the limit, every other hook gives no opinion`);
    }
  });

  test('the idle deadline leaves at least half of the timeout hooks.json gives the hook', () => {
    for (const reg of loaded.registrations) {
      // A hook that runs in the background and only records holds nothing up: it may leave the timeout to Claude Code.
      if (reg.class === 'record' && reg.timeout === null) continue;
      assert.ok(reg.timeout > 0, `${reg.plugin}/${reg.script} on ${reg.event} has no timeout`);
      assert.ok(reg.stdin.idleMs <= (reg.timeout * 1000) / 2, `${reg.plugin}/${reg.script} on ${reg.event}: idle ${reg.stdin.idleMs} ms against a ${reg.timeout} s timeout`);
    }
  });
});

describe('stdin limits: a pipe that is never closed', { concurrency: true }, () => {
  for (const [file, hook] of hooks) {
    for (const [label, feed] of [
      ['nothing is written', () => {}],
      ['half a payload is written', (stdin) => { stdin.write('{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf '); }],
    ]) {
      test(`${hook.plugin}/${hook.script} returns within its idle deadline when ${label} (${hook.stdin?.onLimit})`, async () => {
        const r = await run(file, feed);
        assertPolicy(r, hook, `${hook.script}, ${label}`, /hook input was unreadable: stdin was not closed within \d+ ms/);
        assert.ok(r.ms <= hook.stdin.idleMs + START_SLACK_MS, `${hook.script}: took ${r.ms} ms against an idle deadline of ${hook.stdin.idleMs} ms`);
      });
    }
  }
});

describe('stdin limits: a payload over the cap', () => {
  const buffers = new Map();
  const over = (bytes) => {
    if (!buffers.has(bytes)) buffers.set(bytes, Buffer.alloc(bytes + 1, 0x78));
    return buffers.get(bytes);
  };
  for (const [file, hook] of hooks) {
    test(`${hook.plugin}/${hook.script} handles one byte over its cap by its policy (${hook.stdin?.onLimit})`, async () => {
      const r = await run(file, (stdin) => { stdin.end(over(hook.stdin.maxBytes)); });
      // A large file or a large call to a connector can be honest work: a person is asked. A command that long is refused.
      if (hook.stdin.onLimit === 'deny' && hook.id !== 'guard-bash') {
        assert.deepEqual([r.status, opinionOf(r)], [0, 'ask'], `${hook.script}: ${r.stdout}${r.stderr}`);
        assert.match(r.stdout, /could not read this (?:write|call): the call is larger than a hook may read/);
        return;
      }
      assertPolicy(r, hook, `${hook.script}, ${hook.stdin.maxBytes + 1} bytes`, /hook input was unreadable: stdin is larger than the \d+-byte limit/);
    });
  }

  test('a payload exactly at the cap is still read: it is refused for what it is, not for its size', async () => {
    const [file, hook] = [...hooks].find(([, h]) => h.id === 'guard-bash');
    const r = await run(file, (stdin) => { stdin.end(Buffer.alloc(hook.stdin.maxBytes, 0x78)); });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /stdin is not valid JSON/);
  });
});
