/**
 * Which plugins are installed and enabled (ROADMAP M12). Node standard library only.
 *
 *   enabledPluginNames({root, home})   the merged enabledPlugins set, or null when no settings file
 *                                      names one (callers then treat every plugin as enabled).
 *   unreadSettings({root, home})       [{ name, reason }]: the settings files that are there and could not be
 *                                      read, so that what enabledPluginNames() answers is not the whole truth.
 *   defaultPluginsDir()                the directory that holds emberdoor-core and its siblings, in
 *                                      both the repository layout (plugins/<name>/) and the cache
 *                                      layout (<marketplace>/<name>/<version>/).
 *   sameRelease(name)                  the folder of a plugin in the release the running plugin is
 *                                      of, whether or not it exists: { root, version }.
 *   pluginRoots(pluginsDir)            [{ name, root }], one per plugin, highest version in a cache.
 *   packSources({pluginsDir, enabled}) [{ plugin, root, packsDir }] for every enabled plugin that
 *                                      ships a packs/ directory.
 *   pluginFolders(pluginsDir)          the plugin folders of a checkout, without the folders kept
 *                                      at the paths of a former name (stubs).
 *   currentProduct(coreRoot)           the name the running plugin ships under (lib/names.mjs).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ownPlugin, pluginNamed } from './names.mjs';

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = ['.claude-plugin', 'plugin.json'];

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch { return null; }
}

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/* ------------------------------------------------ folders under plugins/ in a checkout */

/**
 * A stub is a file kept at the path a script of ours had before a rename: this line, then one
 * import of the same script's present path. A local install starts scripts by absolute path, so
 * without the stub its gates would stop.
 */
export const STUB_MARK = '// Stub at an old path.';
const STUB = new RegExp(`^(?:#![^\\r\\n]*\\r?\\n)?${STUB_MARK.replace(/[.]/g, '\\.')}[^\\r\\n]*\\r?\\nimport '\\.\\./\\.\\./([a-z0-9-]+)/[a-z0-9-]+/[A-Za-z0-9._-]+\\.mjs';\\s*$`);

/** The plugin a stub leads to, or null when the text is anything but a stub. */
function stubTarget(text) {
  const plugin = STUB.exec(text)?.[1];
  return plugin && ownPlugin(plugin) !== null ? plugin : null;
}

export const isStub = (text) => stubTarget(text) !== null;

/**
 * Is a folder made of these file texts only stubs? Judged on every file, so that a plugin which
 * lost its manifest, or a file added beside the stubs, still reaches every check.
 */
export function onlyStubs(folderName, texts) {
  return ownPlugin(folderName) !== null && texts.length > 0
    && texts.every((t) => { const to = stubTarget(t); return to !== null && to !== folderName; });
}

/** The text of every file below `dir`; an entry that is not a plain file or folder reads as ''. */
function textsBelow(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return textsBelow(full);
    return [e.isFile() ? fs.readFileSync(full, 'utf8') : ''];
  });
}

export function isStubFolder(dir) {
  if (ownPlugin(path.basename(dir)) === null || fs.existsSync(path.join(dir, ...MANIFEST))) return false;
  return onlyStubs(path.basename(dir), textsBelow(dir));
}

/**
 * The names of the plugin folders in a checkout's plugins/, sorted: every folder that is not made
 * only of stubs. One without a manifest is included, for the caller to report. The one way any
 * script here lists plugins/. Throws when `pluginsDir` cannot be read.
 */
export function pluginFolders(pluginsDir) {
  return fs.readdirSync(pluginsDir).filter((n) => isDir(path.join(pluginsDir, n)) && !isStubFolder(path.join(pluginsDir, n))).sort();
}

/** The product name in this plugin's own manifest: `emberdoor-core` gives `emberdoor`. */
export function currentProduct(coreRoot = CORE_ROOT) {
  const name = readJson(path.join(coreRoot, ...MANIFEST))?.name;
  const short = ownPlugin(name);
  if (!short) throw new Error(`${path.join(coreRoot, ...MANIFEST)} does not name a plugin of this product`);
  return name.slice(0, -(short.length + 1));
}

/** A plugin name of ours as it is spelled now; any other name unchanged. */
function presentName(name) {
  const short = ownPlugin(name);
  if (short === null) return name;
  try { return pluginNamed(currentProduct(), short); } catch { return name; }
}

/** The settings files that say which plugins are enabled, the later one winning, by the name a person knows. */
const settingsOf = (root, home) => [
  { name: '~/.claude/settings.json', file: path.join(home, '.claude', 'settings.json') },
  { name: '.claude/settings.json', file: path.join(root, '.claude', 'settings.json') },
  { name: '.claude/settings.local.json', file: path.join(root, '.claude', 'settings.local.json') },
];

/** Why JSON that parsed is no settings file with a list of plugins, or null. */
export function wrongSettingsShape(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'is not an object';
  if (!Object.hasOwn(data, 'enabledPlugins')) return null;
  const list = data.enabledPlugins;
  const known = Array.isArray(list) ? list.every((k) => typeof k === 'string') : list !== null && typeof list === 'object';
  return known ? null : 'has an "enabledPlugins" that is no list of plugins';
}

export function unreadSettings({ root = process.cwd(), home = os.homedir() } = {}) {
  return settingsOf(root, home).flatMap(({ name, file }) => {
    let text;
    try { text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (err) {
      return ['ENOENT', 'ENOTDIR'].includes(err.code) ? [] : [{ name, reason: `${name} cannot be read (${err.code})` }];
    }
    if (!text.trim()) return [];
    let wrong;
    try { wrong = wrongSettingsShape(JSON.parse(text)); } catch { wrong = 'is not valid JSON'; }
    return wrong ? [{ name, reason: `${name} ${wrong}` }] : [];
  });
}

/**
 * Claude Code merges `enabledPlugins` across scopes — user, then project, then project-local — and
 * `/plugin install` records enablement in the USER file. Later scopes win, and `false` is a
 * disable, not an absence. Moved here from bin/emberdoor.mjs so the pack loader shares it.
 */
export function enabledPluginNames({ root = process.cwd(), home = os.homedir() } = {}) {
  const files = settingsOf(root, home).map((f) => f.file);
  const state = {};
  let sawAny = false;
  for (const file of files) {
    const settings = readJson(file);
    const raw = settings && typeof settings === 'object' ? settings.enabledPlugins : null;
    if (!raw) continue;
    const entries = Array.isArray(raw) ? raw.map((k) => [k, true]) : Object.entries(raw);
    for (const [key, on] of entries) {
      // A settings file may still use a former name of ours: Claude Code follows the rename.
      state[presentName(String(key).split('@')[0])] = Boolean(on);
      sawAny = true;
    }
  }
  if (!sawAny) return null;
  return new Set(Object.entries(state).filter(([, on]) => on).map(([name]) => name));
}

/** Cache layout: <marketplace>/<plugin>/<version>/. The parent is then named after the plugin. */
function inCache(coreRoot) {
  const parent = path.dirname(coreRoot);
  const coreName = readJson(path.join(coreRoot, ...MANIFEST))?.name;
  return Boolean(coreName) && path.basename(parent) === coreName && !fs.existsSync(path.join(parent, ...MANIFEST));
}

/** The directory holding emberdoor-core and its siblings. */
export function defaultPluginsDir(coreRoot = CORE_ROOT) {
  const parent = path.dirname(coreRoot);
  return inCache(coreRoot) ? path.dirname(parent) : parent;
}

/**
 * Where the plugin `name` is in the release the running plugin belongs to. All plugins share one
 * release number, so in a cache that is the folder of the same version, in the same marketplace:
 * never an older or newer copy beside it. `version` is null in a checkout, which holds one release.
 */
export function sameRelease(name, coreRoot = CORE_ROOT) {
  const dir = path.join(defaultPluginsDir(coreRoot), name);
  if (!inCache(coreRoot)) return { root: dir, version: null };
  const version = path.basename(coreRoot);
  return { root: path.join(dir, version), version };
}

const versionKey = (v) => v.split(/[.-]/).map((p) => (/^\d+$/.test(p) ? p.padStart(8, '0') : p)).join('.');

function asPlugin(dir) {
  if (fs.existsSync(path.join(dir, ...MANIFEST)) || isDir(path.join(dir, 'packs'))) {
    return { name: readJson(path.join(dir, ...MANIFEST))?.name ?? path.basename(dir), root: dir };
  }
  return null;
}

/** One entry per plugin; a cache directory of versions contributes its highest version only. */
export function pluginRoots(pluginsDir) {
  let names = [];
  try { names = fs.readdirSync(pluginsDir).sort(); } catch { return []; }
  const out = [];
  for (const name of names) {
    const dir = path.join(pluginsDir, name);
    if (!isDir(dir)) continue;
    const direct = asPlugin(dir);
    if (direct) { out.push(direct); continue; }
    const versions = fs.readdirSync(dir).filter((v) => isDir(path.join(dir, v)) && asPlugin(path.join(dir, v)));
    versions.sort((a, b) => versionKey(b).localeCompare(versionKey(a)));
    if (versions.length) out.push(asPlugin(path.join(dir, versions[0])));
  }
  return out;
}

/** Every enabled plugin that ships packs/. `enabled` null means every plugin found. */
export function packSources({ pluginsDir = defaultPluginsDir(), enabled = null } = {}) {
  return pluginRoots(pluginsDir)
    .filter((p) => enabled === null || enabled.has(p.name))
    .filter((p) => isDir(path.join(p.root, 'packs')))
    .map((p) => ({ plugin: p.name, root: p.root, packsDir: path.join(p.root, 'packs') }));
}
