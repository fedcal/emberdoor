/** REQ-DELIV-014: from a session, an outward operation is asked. In a headless run Claude Code turns the question into a denial. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';

import { TENANT_FILE } from '../lib/tenant.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { shellTenant } from './fixtures/shell-target.mjs';

after(cleanTemps);
const HOOKS = fileURLToPath(new URL('../../emberdoor-core/hooks/', import.meta.url));
const root = tempDir('outward-');
fs.mkdirSync(path.dirname(path.join(root, TENANT_FILE)), { recursive: true });
fs.writeFileSync(path.join(root, path.dirname(TENANT_FILE), 'config.json'), '{}');
fs.writeFileSync(path.join(root, TENANT_FILE), JSON.stringify(shellTenant()));

function hook(name, tool, input) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, name)], {
    cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root },
    input: JSON.stringify({ session_id: 's', cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: input }),
  });
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : { permissionDecision: r.status === 0 ? 'none' : `exit ${r.status}` };
}
const shell = (command) => hook('guard-bash.mjs', 'Bash', { command });

test('the deploy command of the delivery file is asked, and its environment named', () => {
  const said = shell('sh ci/deploy.sh');
  assert.equal(said.permissionDecision, 'ask');
  assert.match(said.permissionDecisionReason, /outward-command[\s\S]*deploy command for .*production/);
  assert.equal(shell('sh ci/smoke.sh').permissionDecision, 'none');
});

test('setup --apply is asked, and its plan is not', () => {
  assert.equal(shell('emberdoor delivery setup --apply').permissionDecision, 'ask');
  assert.equal(shell('emberdoor delivery setup --plan').permissionDecision, 'none');
});

test('a connector tool that writes is asked, and one that starts any workflow is said to have no undo', () => {
  assert.equal(hook('connector-gate.mjs', 'mcp__github__create_issue', {}).permissionDecision, 'ask');
  const said = hook('connector-gate.mjs', 'mcp__github__actions_run_trigger', {});
  assert.deepEqual([said.permissionDecision, /irreversible/.test(said.permissionDecisionReason)], ['ask', true]);
});
