/**
 * Plugins of ours that the settings enable and the computer's record does not hold (#292). Claude
 * Code loads such a plugin not at all, and says nothing: enabling is not installing.
 *
 * Read by name, whichever marketplace name the key uses, so that a former name raises no false
 * alarm. A record that lists the plugin for another project counts as installed: this can miss,
 * it does not accuse.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pluginsHome } from './marketplace.mjs';
import { isOwnPluginKey, ownPlugin } from './names.mjs';
import { unreadSettings } from './plugins.mjs';

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const parsed = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const shortName = (key) => ownPlugin(key.split('@')[0]);

/** Our keys of `enabledPlugins` that are on, user then project then local; the later file wins. */
function enabledKeys(root, home) {
  const state = new Map();
  for (const file of [
    path.join(home, '.claude', 'settings.json'),
    path.join(root, '.claude', 'settings.json'),
    path.join(root, '.claude', 'settings.local.json'),
  ]) {
    let raw;
    try { raw = parsed(file)?.enabledPlugins; } catch { continue; }
    const entries = Array.isArray(raw) ? raw.map((k) => [k, true]) : Object.entries(isObj(raw) ? raw : {});
    for (const [key, on] of entries) {
      if (isOwnPluginKey(key)) state.set(shortName(key), { key, on: Boolean(on) });
    }
  }
  return [...state.values()].filter((e) => e.on).map((e) => e.key);
}

/** `{ status: 'ok', keys }`, or `{ status: 'cnm', reason }` when the settings or the record cannot be read. */
export function notInstalled({ root, home = os.homedir(), env = process.env }) {
  const unread = unreadSettings({ root, home });
  if (unread.length) return { status: 'cnm', reason: unread.map((f) => f.reason).join('; ') };
  const enabled = enabledKeys(root, home);
  if (!enabled.length) return { status: 'ok', keys: [] };
  const file = path.join(pluginsHome(env, home), 'installed_plugins.json');
  let record = {};
  try {
    record = parsed(file)?.plugins;
    if (!isObj(record)) throw new Error('it holds no "plugins" object');
  } catch (err) {
    if (err.code !== 'ENOENT') return { status: 'cnm', reason: `${file} cannot be read (${err.message})` };
    record = {};
  }
  const there = new Set(Object.keys(record).filter(isOwnPluginKey).map(shortName));
  return { status: 'ok', keys: enabled.filter((k) => !there.has(shortName(k))) };
}

const install = (key) => `claude plugin install ${key}`;

/** The `doctor` lines: none when everything enabled is installed. */
export function notInstalledChecks(found) {
  if (found.status === 'cnm') return [{ status: 'cnm', label: `enabled plugins: could-not-measure — ${found.reason}` }];
  if (!found.keys.length) return [];
  return [{
    status: 'note',
    label: `enabled but not installed, so Claude Code does not load ${found.keys.length === 1 ? 'it' : 'them'}: ${found.keys.join(', ')}`,
    detail: found.keys.map(install).join('\n'),
  }];
}

/** The same, as lines for `emberdoor profile`. */
export function notInstalledLines(found) {
  return notInstalledChecks(found).flatMap((c) => [c.label, ...(c.detail ? c.detail.split('\n').map((l) => `  ${l}`) : [])]);
}
