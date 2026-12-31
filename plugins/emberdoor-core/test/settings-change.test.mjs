/**
 * #269: a change to a settings file of Claude Code leaves a row in the metrics log, whoever makes it.
 *
 * The payload is the ConfigChange example of https://code.claude.com/docs/en/hooks (read 2026-12-31);
 * it was not captured from a live event.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project(settings, { init = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-settings-')));
  roots.push(root);
  for (const d of ['.git', '.claude', ...(init ? ['.emberdoor'] : [])]) fs.mkdirSync(path.join(root, d));
  if (init) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  const file = path.join(root, '.claude', 'settings.json');
  if (settings !== undefined) fs.writeFileSync(file, typeof settings === 'string' ? settings : JSON.stringify(settings));
  return { root, file };
}
function change({ root, file }, input = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR)_/.test(k)));
  const payload = { session_id: 'abc123', cwd: root, hook_event_name: 'ConfigChange', source: 'project_settings', file_path: file, ...input };
  return spawnSync('node', [path.join(CORE, 'hooks', 'settings-change.mjs')], { input: JSON.stringify(payload), encoding: 'utf8', cwd: root, env, timeout: 20_000 });
}
function rows({ root }) {
  const log = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  const all = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return all.filter((e) => e.kind === 'settings_change').map(({ ts, ...row }) => { assert.ok(ts); return row; });
}
const ON = { 'emberdoor-core@emberdoor': true, 'emberdoor-dev@emberdoor': true, 'other@elsewhere': false };
const row = (holds, pluginsOn = 0, pluginsOff = 0) => ({ kind: 'settings_change', source: 'project_settings', holds, pluginsOn, pluginsOff });

for (const [name, settings, expected] of [
  ['every hook off', { disableAllHooks: true, enabledPlugins: ON }, row('all-hooks-off', 2)],
  ['a plugin of ours off', { enabledPlugins: { ...ON, 'emberdoor-dev@emberdoor': false } }, row('plugin-off', 1, 1)],
  ['nothing of ours off', { enabledPlugins: ON }, row('nothing-off', 2)],
  ['a file that is not JSON', '{ "disableAllHooks": tr', { kind: 'settings_change', source: 'project_settings', holds: 'unread' }],
  ['a file taken away', undefined, row('no-file')],
]) {
  test(`${name}: one row says what the file holds now, and the change is not blocked`, () => {
    const p = project(settings);
    const r = change(p);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), '');
    assert.deepEqual(rows(p), [expected]);
  });
}

for (const [name, settings, source, expected] of [
  ['only the hooks of the organisation run', { allowManagedHooksOnly: true }, 'policy_settings', row('managed-hooks-only')],
  ['with a plugin of ours that the same file switches on', { allowManagedHooksOnly: true, enabledPlugins: ON }, 'policy_settings', row('managed-hooks-only', 2)],
  ['every hook off is the stronger answer', { allowManagedHooksOnly: true, disableAllHooks: true }, 'policy_settings', row('all-hooks-off')],
  ['the key set to false', { allowManagedHooksOnly: false }, 'policy_settings', row('nothing-off')],
  ['outside the managed settings the key does nothing', { allowManagedHooksOnly: true }, 'project_settings', row('nothing-off')],
]) {
  test(`allowManagedHooksOnly, ${name}: ${expected.holds}`, () => {
    const p = project(settings);
    change(p, { source });
    assert.deepEqual(rows(p), [{ ...expected, source }]);
  });
}

for (const text of ['[]', '{"enabledPlugins":"x"}']) {
  test(`a file of another shape was not read: ${text}`, () => {
    const p = project(JSON.parse(text));
    change(p, { source: 'project_settings' });
    assert.equal(rows(p)[0].holds, 'unread');
  });
}

test('an entry taken away shows as fewer plugins on than the row before', () => {
  const p = project({ enabledPlugins: ON });
  change(p);
  fs.writeFileSync(p.file, JSON.stringify({ enabledPlugins: { 'emberdoor-dev@emberdoor': true } }));
  change(p);
  assert.deepEqual(rows(p).map((r) => r.pluginsOn), [2, 1]);
});

test('the row holds no path, no setting and no name of another plugin', () => {
  const p = project({ enabledPlugins: ON, env: { TOKEN: 'MARK' } });
  change(p);
  assert.doesNotMatch(JSON.stringify(rows(p)), /MARK|other|settings\.json|TOKEN/);
});

test('an event without a file is unread, never nothing-off', () => {
  for (const file_path of [undefined, 7, 'settings.json']) {
    const p = project({});
    change(p, { file_path });
    assert.deepEqual(rows(p).map((r) => r.holds), ['unread'], String(file_path));
  }
});

test('another source, another event and a project without Emberdoor record nothing', () => {
  for (const input of [{ source: 'skills' }, { source: 'MARK' }, { source: undefined }, { hook_event_name: 'PostToolUse' }]) {
    const p = project({});
    assert.equal(change(p, input).status, 0);
    assert.deepEqual(rows(p), []);
  }
  const p = project({}, { init: false });
  assert.equal(change(p).status, 0);
  assert.equal(fs.existsSync(path.join(p.root, '.emberdoor')), false);
});

test('it is registered for the settings files and no rule waits for it', () => {
  const [entry, ...more] = JSON.parse(fs.readFileSync(path.join(CORE, 'hooks', 'hooks.json'), 'utf8')).hooks.ConfigChange;
  assert.deepEqual(more, []);
  assert.deepEqual(entry.matcher.split('|'), ['user_settings', 'project_settings', 'local_settings', 'policy_settings']);
  assert.equal(entry.hooks[0].onFailure, undefined);
});
