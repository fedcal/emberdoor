/** REQ-CONS-FIN-019 and -043: a tool that posts an entry to the books, or submits to a funder or a tax authority (-025, the first half of criterion 3), is asked first and leaves a row. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'department-connectors-'));
fs.mkdirSync(path.join(root, '.git'));
fs.mkdirSync(path.join(root, '.emberdoor'));
after(() => fs.rmSync(root, { recursive: true, force: true }));

const { EMBERDOOR_PROJECT_DIR, CLAUDE_PROJECT_DIR, ...env } = process.env;
const hook = (plugin, file, event, tool) => spawnSync(process.execPath, [path.join(PLUGINS, plugin, 'hooks', file)], {
  cwd: root, encoding: 'utf8', env,
  input: JSON.stringify({ cwd: root, hook_event_name: event, tool_name: tool, session_id: 's', permission_mode: 'default', tool_input: { amount: '1200.00' }, tool_response: {} }),
});
const rows = () => { try { return fs.readFileSync(path.join(root, '.emberdoor', 'audit', 'actions.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };

for (const tool of ['mcp__books__create_journal_entry', 'mcp__books__post_journal', 'mcp__funder_portal__submit_cost_statement', 'mcp__tax_portal__submit_return', 'mcp__tax_portal__pay_tax']) {
  test(`${tool} is asked first, and leaves a row when it runs`, () => {
    const asked = hook('emberdoor-core', 'connector-gate.mjs', 'PreToolUse', tool);
    assert.equal(JSON.parse(asked.stdout).hookSpecificOutput.permissionDecision, 'ask');
    const before = rows().length;
    hook('emberdoor-business', 'action-ledger.mjs', 'PostToolUse', tool);
    assert.equal(rows().length, before + 1);
    assert.ok(JSON.stringify(rows().at(-1)).includes(tool));
    assert.ok(!JSON.stringify(rows()).includes('1200.00'), 'the row holds no figure');
  });
}

test('reading the books is not asked, and leaves no row', () => {
  const before = rows().length;
  assert.equal(hook('emberdoor-core', 'connector-gate.mjs', 'PreToolUse', 'mcp__books__list_journal_entries').stdout.trim(), '');
  hook('emberdoor-business', 'action-ledger.mjs', 'PostToolUse', 'mcp__books__list_journal_entries');
  assert.equal(rows().length, before);
});
