/**
 * An override lifts the one rule it names. The other rules a command breaks still answer,
 * whichever comes first, and the ledger has a row for each. No command here is run.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'guard-bash.mjs');
const DELETE = { gate: 'rm-recursive-force', command: 'rm -rf build' };
const PUSH = { gate: 'git-push-force', command: 'git push --force origin main' };
const RESET = { gate: 'git-reset-hard-remote', command: 'git reset --hard origin/main' };
const REASON = 'cleaning up';

const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function project(gates, enforcement) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'one-rule-')));
  made.push(root);
  const base = path.join(root, STATE_DIRS[0]);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(base);
  fs.writeFileSync(path.join(base, 'config.json'), JSON.stringify({ enforcement }));
  fs.writeFileSync(path.join(base, 'overrides.json'), JSON.stringify({ overrides: gates.map((gate) => ({ gate, reason: REASON, expires: '2999-01-01' })) }));
  return root;
}

function ask(root, command) {
  const r = spawnSync(process.execPath, [HOOK], {
    cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, AI_AGENT: SUPPORTED_AI_AGENT },
    input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: root, tool_name: 'Bash', tool_input: { command } }),
  });
  const said = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
  const decision = r.status === 2 ? 'deny' : said?.permissionDecision ?? 'none';
  const file = path.join(root, STATE_DIRS[0], 'metrics', 'events.jsonl');
  const rows = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  return { decision, text: r.stderr + (said?.permissionDecisionReason ?? ''), rows: rows.map((e) => `${e.kind}:${e.gate}`) };
}

describe('one override, a command that breaks two rules', () => {
  for (const [enforcement, expected] of [['gate', 'deny'], ['warn', 'ask']]) {
    for (const [lifted, other] of [[DELETE, PUSH], [PUSH, DELETE], [PUSH, RESET], [RESET, PUSH]]) {
      for (const parts of [[lifted, other], [other, lifted]]) {
        test(`${enforcement}: ${lifted.gate} lifted, ${parts.map((p) => p.gate).join(' then ')}`, () => {
          const r = ask(project([lifted.gate], enforcement), parts.map((p) => p.command).join(' && '));
          assert.equal(r.decision, expected);
          assert.match(r.text, new RegExp(other.gate));
          assert.ok(r.rows.includes(`gate_blocked:${other.gate}`), r.rows.join());
          assert.ok(!r.rows.includes(`gate_blocked:${lifted.gate}`), r.rows.join());
        });
      }
    }
  }

  test('with both rules lifted the command passes, and the ledger has a row for each', () => {
    const r = ask(project([DELETE.gate, PUSH.gate], 'gate'), `${DELETE.command} && ${PUSH.command}`);
    assert.equal(r.decision, 'none');
    assert.deepEqual([...r.rows].sort(), [PUSH, DELETE].map((p) => `gate_override_used:${p.gate}`).sort());
  });

  test('a protected file written in the same command is still asked about', () => {
    const r = ask(project([DELETE.gate], 'gate'), `${DELETE.command} && echo x > .github/workflows/ci.yml`);
    assert.equal(r.decision, 'ask');
    assert.deepEqual(r.rows, [`gate_override_used:${DELETE.gate}`, 'gate_escalated:protected-path']);
  });

  test('the lifted rule alone passes', () => {
    assert.equal(ask(project([DELETE.gate], 'gate'), DELETE.command).decision, 'none');
  });
});
