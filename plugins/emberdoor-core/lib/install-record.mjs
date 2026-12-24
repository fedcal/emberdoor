/**
 * The install record: `.emberdoor/install-state.json`.
 *
 * `scripts/install.mjs` writes it; `emberdoor uninstall` and `emberdoor repair` read it. Both act
 * on the files it lists and on nothing else. Node standard library only; every path goes
 * through `node:path`, so the same code runs on Windows, Linux and macOS.
 *
 * Recorded paths are POSIX-style and relative to the project root. The record is machine-local
 * and gitignored by `emberdoor init`.
 *
 * TRUST. The record is input, not a promise: it can arrive in a clone or a pull request, edited
 * by whoever wrote it, and it carries its own hashes, so a matching hash proves nothing about
 * who wrote the file. What keeps uninstall and repair inside the project is containment, checked
 * on every read and again immediately before every write or delete:
 *   - a recorded path must be relative, free of `..`, and under one of RECORDED_PREFIXES, the
 *     only directories the installer copies into;
 *   - no component between the project root and the file may be a symlink or junction, and the
 *     real path of the nearest existing ancestor must lie inside the real project root;
 *   - the restore source is the release the running plugin belongs to (sameRelease), never the
 *     record's `repo` field.
 * Safe default: a recorded file whose bytes no longer match its hash (`drift`) is never deleted
 * and never overwritten, and there is deliberately no flag to force either.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { safeWrite } from './safe-write.mjs';
import { OWN_PLUGINS, PRODUCT_NAMES, idNamed, isOwnPluginKey, ownPlugin, pluginAliases, pluginNamed } from './names.mjs';
import { sameRelease } from './plugins.mjs';
import { NEW_STATE_DIR, stateFiles } from './state-folders.mjs';

export const STATE_VERSION = 1;
const RECORD = 'install-state.json';

/** Where `root` keeps its install record, or would: relative to `root`, with `/`. */
export function recordRel(root) {
  const files = stateFiles(root, RECORD);
  return toPosix(path.relative(root, files.find((file) => fs.existsSync(file)) ?? files[0]));
}

/** The only directories `scripts/install.mjs` copies files into. Anything else is unsafe. */
export const RECORDED_PREFIXES = Object.freeze(['.claude/agents/', '.claude/skills/']);

const PLUGIN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/** Relative path with POSIX separators, whatever the platform. */
export function toPosix(rel) {
  return rel.split(path.sep).join('/');
}

function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Is `full` safe to read, create or delete as part of the project at `root`?
 * Walks every component below `root` (never above it: the root itself may legitimately sit
 * behind a symlink, as macOS's temp directory does) with lstat. A symlink or junction anywhere
 * on the way is refused, and so is a non-directory in a directory position. Absent components
 * are accepted — repair creates them — but the real path of the nearest existing ancestor must
 * be inside the real root. Returns { ok: true } or { ok: false, reason }.
 */
export function confined(root, full) {
  let realRoot;
  try { realRoot = fs.realpathSync.native(root); } catch { return { ok: false, reason: 'project root cannot be resolved' }; }
  const rel = path.relative(root, full);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return { ok: false, reason: 'outside the project' };
  const parts = rel.split(path.sep);
  let cur = root;
  let existing = root;
  for (let i = 0; i < parts.length; i++) {
    cur = path.join(cur, parts[i]);
    let st;
    try { st = fs.lstatSync(cur); } catch (err) {
      if (err.code === 'ENOENT') break;
      return { ok: false, reason: `${toPosix(path.relative(root, cur))}: ${err.code || err.message}` };
    }
    if (st.isSymbolicLink()) return { ok: false, reason: `symlink at ${toPosix(path.relative(root, cur))}` };
    if (i < parts.length - 1 && !st.isDirectory()) return { ok: false, reason: `${toPosix(path.relative(root, cur))} is not a directory` };
    existing = cur;
  }
  let realExisting;
  try { realExisting = fs.realpathSync.native(existing); } catch { return { ok: false, reason: 'path cannot be resolved' }; }
  if (!isInside(realRoot, realExisting)) return { ok: false, reason: 'resolves outside the project' };
  return { ok: true };
}

/**
 * Create `dir` (inside `root`) one component at a time, refusing to pass through a symlink.
 * `mkdirSync({ recursive: true })` would follow one planted between the check and the copy.
 */
export function mkdirConfined(root, dir) {
  const rel = path.relative(root, dir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('outside the project');
  let cur = root;
  for (const part of rel.split(path.sep)) {
    cur = path.join(cur, part);
    let st;
    try { st = fs.lstatSync(cur); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      fs.mkdirSync(cur);
      continue;
    }
    if (st.isSymbolicLink() || !st.isDirectory()) throw new Error(`${toPosix(path.relative(root, cur))} is not a plain directory`);
  }
}

/**
 * Resolve a recorded path against `root`. Returns null when the record is unsafe: absolute,
 * drive-qualified, containing `..`, outside RECORDED_PREFIXES, or resolving outside the root.
 * Lexical only; `inspectFile` adds the filesystem check.
 */
export function resolveRecorded(root, recorded) {
  if (typeof recorded !== 'string' || !recorded) return null;
  if (path.posix.isAbsolute(recorded) || path.win32.isAbsolute(recorded)) return null;
  const parts = recorded.split(/[\\/]/);
  if (parts.some((p) => p === '..' || p === '.' || p === '' || p.includes(':'))) return null;
  const posix = parts.join('/');
  if (!RECORDED_PREFIXES.some((prefix) => posix.startsWith(prefix) && posix.length > prefix.length)) return null;
  const full = path.join(root, ...parts);
  const rel = path.relative(root, full);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return full;
}

/** Read the record. Returns { state } or { error: 'absent' | 'unreadable', detail }. */
export function readState(root) {
  const file = path.join(root, recordRel(root));
  const safe = confined(root, file);
  if (!safe.ok) return { error: 'unreadable', file, detail: `refusing the record: ${safe.reason}` };
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (err) {
    return err.code === 'ENOENT' ? { error: 'absent', file } : { error: 'unreadable', file, detail: err.message };
  }
  try {
    const state = JSON.parse(raw.replace(/^﻿/, ''));
    if (!state || typeof state !== 'object' || state.version !== STATE_VERSION || !Array.isArray(state.files)) {
      return { error: 'unreadable', file, detail: `not an install-state record of version ${STATE_VERSION}` };
    }
    return { state, file };
  } catch (err) {
    return { error: 'unreadable', file, detail: err.message };
  }
}

/**
 * Classify one recorded file against the disk.
 *   ok       exists with the recorded hash
 *   missing  does not exist
 *   drift    exists with different bytes (or is not a regular file)
 *   unsafe   the recorded path is not a safe relative path, or reaches outside the project
 *            through a symlink
 */
export function inspectFile(root, entry) {
  const full = resolveRecorded(root, entry?.path);
  if (!full) return { entry, status: 'unsafe', full: null };
  const target = installTargetOf(entry);
  if (!target.ok) return { entry, status: 'unsafe', full: null, detail: target.reason };
  const safe = confined(root, full);
  if (!safe.ok) return { entry, status: 'unsafe', full: null, detail: safe.reason };
  let st;
  try { st = fs.lstatSync(full); } catch (err) {
    if (err.code === 'ENOENT') return { entry, status: 'missing', full };
    return { entry, status: 'drift', full, detail: err.message };
  }
  if (!st.isFile()) return { entry, status: 'drift', full, detail: 'not a regular file' };
  const status = sha256(fs.readFileSync(full)) === entry.sha256 ? 'ok' : 'drift';
  return { entry, status, full };
}

export function inspectAll(root, state) {
  return state.files.map((entry) => inspectFile(root, entry));
}

/**
 * Is `entry` a file `scripts/install.mjs` could have written? The record is writable from the
 * shell, so every entry is checked against what the installer actually does: it copies
 * `plugins/<plugin>/<rel>` to `.claude/<rel>` and nowhere else (re-review of 03a6e37). An entry
 * whose path is not `.claude/` + its source's `rel`, or whose source is not a file shipped in a
 * Emberdoor plugin, is refused: otherwise `uninstall` would delete, and `repair` create, any file
 * under .claude/agents or .claude/skills a forged record names (a hash of a person's own agent is
 * easy to compute from the shell). A file of the person's own that has exactly the name of a
 * shipped Emberdoor agent or skill file is still indistinguishable; that residual is documented.
 */
export function installTargetOf(entry) {
  const rel = entry?.source?.rel;
  if (typeof rel !== 'string' || entry?.path !== `.claude/${rel}`) return { ok: false, reason: 'not where the installer puts its source' };
  if (ownPlugin(entry.source.plugin) === null) return { ok: false, reason: 'not an Emberdoor plugin' };
  if (!sourceFor(entry)) return { ok: false, reason: notInstalled(entry.source.plugin) ?? 'no such file in the Emberdoor plugin' };
  return { ok: true };
}

/** Why a plugin of ours cannot vouch for a file: this release of it is not in the cache. Else null. */
function notInstalled(plugin) {
  const places = [plugin, ...pluginAliases(plugin)].map((p) => sameRelease(p));
  if (places[0].version === null || places.some((p) => fs.existsSync(p.root))) return null;
  return `${plugin} ${places[0].version} is not installed: install it, or run this command from the clone the project was set up with`;
}

/** A hook the installer could have added, read from the JSON text of its key, whatever our name was. */
const EMBERDOOR_HOOK = new RegExp(`[\\\\/]+plugins[\\\\/]+(?:${PRODUCT_NAMES.join('|')})(?:-[a-z0-9]+)*[\\\\/]+hooks[\\\\/]+[^\\\\/"]+\\.mjs`);
/** Every MCP server name we ship, and the names our own server had. */
function shippedMcpServers() {
  const plugins = PRODUCT_NAMES.flatMap((product) => OWN_PLUGINS.map((short) => pluginNamed(product, short)));
  const servers = plugins.flatMap((p) => Object.keys(readJsonFile(path.join(sameRelease(p).root, '.mcp.json'))?.mcpServers || {}));
  return new Set(servers.flatMap((n) => [n, ...pluginAliases(n)]));
}

/**
 * Where `repair` copies a missing file from, or null when there is no trustworthy source.
 * Always the release the running CLI belongs to; the record's `repo` field is ignored,
 * because whoever edited the record chose it.
 *
 * A record written while the product had another name says so in the plugin's name and sometimes in
 * the file's own (an agent called after the product); the same file is then looked for under our
 * other names (names.mjs).
 */
export function sourceFor(entry) {
  const { plugin, rel } = entry?.source || {};
  if (typeof plugin !== 'string' || typeof rel !== 'string') return null;
  // One spelling per product name, never every combination: a forged record chooses the length.
  const rels = new Set([rel, ...PRODUCT_NAMES.map((n) => rel.split('/').map((part) => idNamed(n, part)).join('/'))]);
  for (const p of [plugin, ...pluginAliases(plugin)]) {
    for (const r of rels) {
      const file = shippedFile(p, r);
      if (file) return file;
    }
  }
  return null;
}

function shippedFile(plugin, rel) {
  if (!PLUGIN_NAME.test(plugin) || plugin.includes('..')) return null;
  if (!rel) return null;
  const parts = rel.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || /[\\:]/.test(p))) return null;
  if (!['agents', 'skills'].includes(parts[0])) return null;
  const base = sameRelease(plugin).root;
  const file = path.join(base, ...parts);
  if (!confined(base, file).ok) return null;
  try { return fs.lstatSync(file).isFile() ? file : null; } catch { return null; }
}

/** Remove empty directories upward from `dir`, stopping at (and never removing) `stop`. */
export function pruneEmptyDirs(dir, stop) {
  let cur = dir;
  while (cur !== stop && cur.startsWith(stop + path.sep)) {
    try {
      if (fs.readdirSync(cur).length) return;
      fs.rmdirSync(cur);
    } catch { return; }
    cur = path.dirname(cur);
  }
}

/* --------------------------------------------------- settings.json / .mcp.json */

/**
 * Remove exactly what the installer added to the shared JSON files, and nothing it merely
 * found there. Returns a list of human-readable actions; writes only when `apply` is true.
 */
export function revertMerges(root, state, apply) {
  const actions = [];
  const m = state.merged || {};

  const settingsFile = path.join(root, '.claude', 'settings.json');
  const settings = confined(root, settingsFile).ok ? readJsonFile(settingsFile) : null;
  if (settings && m.settings) {
    const next = structuredClone(settings);
    const refusedBefore = actions.length;
    // The record is writable from the shell: only entries the installer could have added are
    // removed, never another plugin, a person's own hook or another MCP server (re-review of 03a6e37).
    for (const key of m.settings.enabledPlugins || []) {
      if (!isOwnPluginKey(key)) { actions.push(`settings.json: refused enabledPlugins "${key}" (not an Emberdoor plugin)`); continue; }
      // Claude Code renames an id after a plugin changed its name, and the record does not follow:
      // the same plugin in the same marketplace is then the entry that was added.
      const [name, marketplace] = key.split('@');
      const there = [key, ...pluginAliases(name).map((alias) => `${alias}@${marketplace}`)].find((k) => next.enabledPlugins && Object.hasOwn(next.enabledPlugins, k));
      if (there) {
        delete next.enabledPlugins[there];
        actions.push(`settings.json: remove enabledPlugins "${there}"`);
      }
    }
    // The names the installer added. `true`, written up to 0.3.5, does not say which.
    const added = m.settings.marketplace;
    for (const id of PRODUCT_NAMES.filter((n) => added === true || (Array.isArray(added) && added.includes(n)))) {
      if (!next.extraKnownMarketplaces?.[id]) continue;
      delete next.extraKnownMarketplaces[id];
      actions.push(`settings.json: remove extraKnownMarketplaces "${id}"`);
    }
    for (const { event, key } of m.settings.hooks || []) {
      if (typeof key !== 'string' || !EMBERDOOR_HOOK.test(key)) { actions.push(`settings.json: refused ${event} hook (not an Emberdoor hook)`); continue; }
      const entries = next.hooks?.[event];
      if (!Array.isArray(entries)) continue;
      let removed = false;
      next.hooks[event] = entries
        .map((e) => {
          if (!Array.isArray(e.hooks)) return e;
          const keep = e.hooks.filter((h) => JSON.stringify([h.type, h.command, h.args || []]) !== key);
          if (keep.length !== e.hooks.length) removed = true;
          return { ...e, hooks: keep };
        })
        .filter((e) => !Array.isArray(e.hooks) || e.hooks.length);
      if (removed) actions.push(`settings.json: remove ${event} hook`);
      if (!next.hooks[event].length) delete next.hooks[event];
    }
    for (const k of ['enabledPlugins', 'extraKnownMarketplaces', 'hooks']) {
      if (next[k] && !Object.keys(next[k]).length) delete next[k];
    }
    if (apply && actions.some((a, i) => i >= refusedBefore && !a.includes(': refused '))) writeOrRemove(root, settingsFile, next, m.settings.created);
  }

  const mcpFile = path.join(root, '.mcp.json');
  const mcp = confined(root, mcpFile).ok ? readJsonFile(mcpFile) : null;
  if (mcp && m.mcp) {
    const next = structuredClone(mcp);
    const before = actions.length;
    const shipped = shippedMcpServers();
    let refused = 0;
    for (const name of m.mcp.servers || []) {
      if (!shipped.has(name)) { actions.push(`.mcp.json: refused server "${name}" (not an Emberdoor server)`); refused += 1; continue; }
      if (next.mcpServers && name in next.mcpServers) {
        delete next.mcpServers[name];
        actions.push(`.mcp.json: remove server "${name}"`);
      }
    }
    if (next.mcpServers && !Object.keys(next.mcpServers).length) delete next.mcpServers;
    if (apply && actions.length - refused > before) writeOrRemove(root, mcpFile, next, m.mcp.created);
  }
  return actions;
}

/**
 * The shared files `revertMerges` would edit that are reached through a symlink or resolve
 * outside the project. `revertMerges` skips them; the caller reports them as `unsafe`.
 */
export function unsafeSharedFiles(root) {
  return [path.join('.claude', 'settings.json'), '.mcp.json']
    .map((rel) => ({ rel: toPosix(rel), check: confined(root, path.join(root, rel)) }))
    .filter(({ check }) => !check.ok)
    .map(({ rel, check }) => ({ path: rel, reason: check.reason }));
}

/** Things the installer merged into shared files that uninstall deliberately leaves alone. */
export function leftInPlace(state, stateDir = NEW_STATE_DIR) {
  const m = state.merged || {};
  const out = [];
  if (m.claudeMd) out.push('CLAUDE.md: the "## Emberdoor" section (yours to edit)');
  if ((m.settings?.permissions || []).length) {
    out.push(`settings.json: ${m.settings.permissions.length} permission rule(s) added by the profile`);
  }
  out.push(`${stateDir}/ project state (memory, runbooks, config): your data, never removed`);
  return out;
}

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/**
 * Write `data`; if the installer created the file and nothing else remains, delete it.
 * Containment is re-checked here, immediately before acting, not only when the file was read.
 */
function writeOrRemove(root, file, data, created) {
  if (!confined(root, file).ok) return;
  if (created && !Object.keys(data).length) fs.rmSync(file, { force: true });
  else safeWrite(root, file, JSON.stringify(data, null, 2) + '\n');
}
