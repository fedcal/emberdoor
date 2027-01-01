import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { put, run, tmp } from './helpers.mjs';

test('assets of the calendar: a row, not expired, permitted on the channel', () => {
  const check = (right, asset = 'a.png') => {
    const dir = tmp();
    put(dir, 'content-calendar.csv', `channel,asset\nlinkedin,${asset}\n`);
    put(dir, '.emberdoor/registers/asset-rights.json', { rows: [{ file: 'a.png', channels: ['social'], ...right }] });
    return run('check-assets.mjs', ['--root', dir, '--on', '2026-12-31']);
  };
  assert.equal(check({}).code, 0);
  assert.equal(check({ expires: '2026-12-31' }).code, 0);
  assert.equal(check({ expires: '2026-12-30' }).code, 1);
  assert.equal(check({ channels: ['print'] }).code, 1);
  assert.match(check({}, 'b.png').out, /content-calendar\.csv row 2: b\.png has no row/);
  assert.equal(run('check-assets.mjs', ['--root', tmp()]).code, 2);
});

test('a public reply tool is asked by the gate and leaves one ledger row', () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  const hook = (plugin, name, event) => spawnSync(process.execPath, [fileURLToPath(new URL(`../../${plugin}/hooks/${name}`, import.meta.url))], {
    cwd: root, encoding: 'utf8', timeout: 20000,
    env: { ...process.env, EMBERDOOR_PROFILES_DIR: fileURLToPath(new URL('../../emberdoor-core/profiles', import.meta.url)), EMBERDOOR_PROJECT_DIR: '', CLAUDE_PROJECT_DIR: '' },
    input: JSON.stringify({ cwd: root, hook_event_name: event, tool_name: 'mcp__acme_social__reply_to_comment', session_id: 's', permission_mode: 'default', tool_input: {}, tool_response: {} }),
  });
  assert.match(hook('emberdoor-core', 'connector-gate.mjs', 'PreToolUse').stdout, /"permissionDecision":\s*"ask"/);
  hook('emberdoor-business', 'action-ledger.mjs', 'PostToolUse');
  const rows = fs.readFileSync(path.join(root, '.emberdoor', 'audit', 'actions.jsonl'), 'utf8').trim().split('\n');
  assert.equal(rows.length, 1);
  assert.equal(JSON.parse(rows[0]).tool, 'mcp__acme_social__reply_to_comment');
});
