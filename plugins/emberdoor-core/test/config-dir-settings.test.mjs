/** With CLAUDE_CONFIG_DIR set, the user's settings are read from the folder it names, not from ~/.claude (#444). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { hookOverlaps } from '../lib/coexistence.mjs';
import { notInstalled } from '../lib/not-loaded.mjs';
import { enabledPluginNames } from '../lib/plugins.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** A home whose ~/.claude switches on one plugin, and a config folder that switches on another and holds a hook. */
function machine(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-configdir-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const put = (rel, value) => {
    const file = path.join(base, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value));
  };
  put('home/.claude/settings.json', { enabledPlugins: { 'emberdoor-legal@emberdoor': true } });
  put('elsewhere/settings.json', {
    enabledPlugins: { 'emberdoor-dev@emberdoor': true },
    hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'true' }] }] },
  });
  put('elsewhere/plugins/installed_plugins.json', { version: 2, plugins: {} });
  return { home: path.join(base, 'home'), root: path.join(base, 'project'), env: { CLAUDE_CONFIG_DIR: path.join(base, 'elsewhere') } };
}

test('the plugins that are on come from the folder CLAUDE_CONFIG_DIR names', (t) => {
  const { home, root, env } = machine(t);
  assert.deepEqual([...enabledPluginNames({ root, home, env })], ['emberdoor-dev']);
  assert.deepEqual([...enabledPluginNames({ root, home, env: {} })], ['emberdoor-legal']);
});

test('a plugin switched on there and not installed is reported, one of ~/.claude is not', (t) => {
  const { home, root, env } = machine(t);
  const r = notInstalled({ root, home, env });
  assert.deepEqual(r.keys, ['emberdoor-dev@emberdoor'], JSON.stringify(r));
});

test('a hook of yours in that folder is seen beside ours', (t) => {
  const { home, root, env } = machine(t);
  const inventory = { status: 'ok', plugins: [] };
  const r = hookOverlaps({ pluginRoot: PLUGIN, emberdoorName: 'emberdoor-core', inventory, home, projectRoot: root, env });
  assert.ok(r.overlaps.some((o) => o.includes('user settings')), JSON.stringify(r.overlaps));
});
