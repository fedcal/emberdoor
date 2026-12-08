/**
 * Where Foundry's configuration layers live, and whether a path is one of them (ROADMAP M95).
 * Node standard library only.
 *
 * The layers, lowest to highest (ADR-0006, with the maintainer's decisions of 2026-12-08):
 *
 *   defaults  inside the plugin
 *   global    one person, every project: XDG_CONFIG_HOME/foundry/config.json when that variable
 *             holds an absolute path, else HOME/.config/foundry/config.json; on Windows
 *             APPDATA\foundry\config.json, else HOME\AppData\Roaming\foundry\config.json
 *   team      the project's tracked .foundry/config.json (with overrides.json and approvals.json)
 *   local     one person, one project: the untracked local file beside the team file
 *   managed   installed by an administrator, above everything: one fixed system path per OS, on
 *             the model of Claude Code's managed settings (managedConfigFile below)
 *
 * THIS MODULE DOES NOT READ A LAYER YET. Decision D34 orders the work: a personal layer may switch
 * gates off, so the gate on writes to the layer files is the only barrier between an agent and
 * switched-off gates, and it ships before the first line that reads one. What is here is what
 * that gate needs: the names, the paths, and the test "is this path a layer file". The guards
 * (hooks/guard-write.mjs, hooks/guard-bash.mjs through lib/switchboard-write.mjs) import them, so
 * the reader that follows cannot read a file the guards do not gate. This is also the only module
 * that spells the local file's name: every other one imports it.
 *
 * Reads the disk (realpath, lstat, stat, readlink) to follow links; never the content of a file.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const STATE_DIR = '.foundry';
export const TEAM_FILE = 'config.json';
export const LOCAL_FILE = 'config.local.json';
/** The files beside the team layer that only the team layer has: no personal variant is read. */
export const TEAM_ONLY_FILES = Object.freeze(['overrides.json', 'approvals.json']);
/** Every file directly inside `.foundry/` that decides whether a gate is on or what it lets through. */
export const SWITCHBOARD_FILE_NAMES = Object.freeze([TEAM_FILE, LOCAL_FILE, ...TEAM_ONLY_FILES]);
export const GLOBAL_DIR = 'foundry';
export const GLOBAL_FILE = 'config.json';

const flavour = (platform) => (platform === 'win32' ? path.win32 : path.posix);

/**
 * The managed layer: one fixed path per operating system, in a directory only an administrator
 * can write. The model is Claude Code's managed settings file, whose locations were read from
 * https://code.claude.com/docs/en/managed-settings.md on 2026-12-08:
 * `/Library/Application Support/ClaudeCode/`, `/etc/claude-code/` and `C:\Program Files\ClaudeCode\`.
 * Foundry uses the sibling directory under the same parent. Nothing moves it: a session that
 * could point this path elsewhere could remove the one layer nobody is meant to override. The
 * Windows path is therefore the literal drive C, not %ProgramFiles%.
 */
export function managedConfigFile(platform = process.platform) {
  if (platform === 'darwin') return '/Library/Application Support/Foundry/managed-config.json';
  if (platform === 'win32') return 'C:\\Program Files\\Foundry\\managed-config.json';
  return '/etc/foundry/managed-config.json';
}

/** The global file a process with this environment and home directory reads. */
export function globalConfigFile({ env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  const p = flavour(platform);
  if (platform === 'win32') {
    const appData = typeof env.APPDATA === 'string' && p.isAbsolute(env.APPDATA) ? env.APPDATA : p.join(home, 'AppData', 'Roaming');
    return p.join(appData, GLOBAL_DIR, GLOBAL_FILE);
  }
  // XDG Base Directory Specification: a relative path in XDG_CONFIG_HOME is invalid and ignored.
  const xdg = typeof env.XDG_CONFIG_HOME === 'string' && p.isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : p.join(home, '.config');
  return p.join(xdg, GLOBAL_DIR, GLOBAL_FILE);
}

/**
 * Every home directory this process could mean: the one the environment names (HOME or
 * USERPROFILE, which `os.homedir()` reads first) and the one the operating system records for the
 * account. They differ when a session sets HOME, and a gate must cover both.
 */
export function homeDirs() {
  const out = [];
  try { out.push(os.homedir()); } catch { /* no home in the environment */ }
  try { out.push(os.userInfo().homedir); } catch { /* the account has no home entry */ }
  return [...new Set(out.filter((h) => typeof h === 'string' && h))];
}

/**
 * Every personal and managed layer file a write gate must cover: `{ files: [{ layer, file }],
 * dirs: [dir] }`. The global file is listed at the location the environment resolves to AND at
 * the default location under every home directory, so a session that sets XDG_CONFIG_HOME or HOME
 * cannot make the other location writable unseen. `dirs` are the directories that hold only a
 * layer file (the global `foundry` directory, the managed directory): replacing one replaces the
 * file without naming it.
 */
export function gatedLayerFiles({ env = process.env, platform = process.platform, homes = homeDirs() } = {}) {
  const p = flavour(platform);
  const files = new Map();
  const add = (layer, file) => { if (!files.has(file)) files.set(file, { layer, file }); };
  for (const home of homes) {
    add('global', globalConfigFile({ env, platform, home }));
    add('global', globalConfigFile({ env: {}, platform, home }));
  }
  add('managed', managedConfigFile(platform));
  const list = [...files.values()];
  return { files: list, dirs: [...new Set(list.map((f) => p.dirname(f.file)))] };
}

// Case-insensitive volumes are the default on macOS and Windows (lib/write-rules.mjs, FOLD_CASE).
const FOLD = process.platform === 'darwin' || process.platform === 'win32';
/** A path as the gates compare it: forward slashes, no trailing slash, case folded where the volume folds. */
export const comparable = (p) => {
  const s = String(p).replace(/\\/g, '/').replace(/\/+$/, '');
  return FOLD ? s.toLowerCase() : s;
};

const MAX_LINK_HOPS = 40;

/** Where a write to `abs` really lands: its deepest existing ancestor resolved, dangling links followed. */
export function landing(abs) {
  let cur = path.resolve(abs);
  const tail = [];
  let hops = 0;
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(cur), ...tail);
    } catch {
      let link = null;
      try {
        if (fs.lstatSync(cur).isSymbolicLink()) link = path.resolve(path.dirname(cur), fs.readlinkSync(cur));
      } catch { /* not there */ }
      if (link && hops < MAX_LINK_HOPS) { hops += 1; cur = link; continue; }
      const parent = path.dirname(cur);
      if (parent === cur) return path.resolve(abs);
      tail.unshift(path.basename(cur));
      cur = parent;
    }
  }
}

const identity = (file) => {
  try {
    const s = fs.statSync(file);
    return s.ino ? `${s.dev}:${s.ino}` : null;
  } catch { return null; }
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LOCAL_TAIL = new RegExp(`(^|/)${escapeRe(STATE_DIR)}/+${escapeRe(LOCAL_FILE)}$`, 'i');

/**
 * Is the absolute path `abs` a personal or managed layer file, or the directory that holds one?
 * `{ layer: "global" | "managed" | "local", file }` or null. Matched three ways, because a link
 * to a layer file, or a link in its place, is the file: by the path as written, by where a write
 * to it lands, and by device and inode (a hard link). `file` is the gated path, never text from
 * the call, so it is safe to show in a reason.
 */
export function personalLayerHit(abs, gated = gatedLayerFiles()) {
  const written = comparable(path.resolve(abs));
  const lands = comparable(landing(abs));
  if (LOCAL_TAIL.test(written) || LOCAL_TAIL.test(lands)) return { layer: 'local', file: `${STATE_DIR}/${LOCAL_FILE}` };
  const id = identity(abs);
  for (const entry of gated.files) {
    const names = [comparable(entry.file), comparable(landing(entry.file))];
    if (names.includes(written) || names.includes(lands)) return entry;
    if (id && id === identity(entry.file)) return entry;
    const dirs = [comparable(path.dirname(entry.file)), comparable(landing(path.dirname(entry.file)))];
    if (dirs.includes(written) || dirs.includes(lands)) return entry;
  }
  return null;
}
