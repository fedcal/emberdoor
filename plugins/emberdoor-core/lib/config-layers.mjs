/**
 * Where Emberdoor's configuration layers live, and whether a path is one of them (ROADMAP M95).
 * Node standard library only.
 *
 * The layers, lowest to highest (ADR-0006, with the maintainer's decisions of 2026-12-08):
 *
 *   defaults  inside the plugin
 *   global    one person, every project: XDG_CONFIG_HOME/emberdoor/config.json when that variable
 *             holds an absolute path, else HOME/.config/emberdoor/config.json; on Windows
 *             APPDATA\emberdoor\config.json, else HOME\AppData\Roaming\emberdoor\config.json
 *   team      the project's tracked .emberdoor/config.json (with overrides.json and approvals.json)
 *   local     one person, one project: the untracked local file beside the team file
 *   managed   installed by an administrator, above everything: one fixed system path per OS, on
 *             the model of Claude Code's managed settings (managedConfigFile below)
 *
 * No code reads the global, the local or the managed file yet. Decision D34 orders the work: a personal
 * layer will be able to switch gates off, so the gate on writes to the layer files ships first
 * (test/config-layer-writes.test.mjs holds the order). This module has the names, the paths and the
 * test "is this path a layer file", which hooks/guard-write.mjs and hooks/guard-bash.mjs import.
 *
 * This is the only module that spells the local file's name: every other one imports it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { foldName } from './fold-name.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from './names.mjs';
import { realPlace } from './real-place.mjs';

/** The state folder as a reason names it. The gates cover it under every name the product has had: STATE_DIRS. */
export const STATE_DIR = STATE_DIRS.at(-1);
export const TEAM_FILE = 'config.json';
export const LOCAL_FILE = 'config.local.json';
/** The files beside the team layer that only the team layer has: no personal variant is read. The last holds what a person decided. */
export const TEAM_ONLY_FILES = Object.freeze(['overrides.json', 'approvals.json', 'decisions.jsonl']);
/** Every file directly inside `.emberdoor/` that decides whether a gate is on or what it lets through. */
export const SWITCHBOARD_FILE_NAMES = Object.freeze([TEAM_FILE, LOCAL_FILE, ...TEAM_ONLY_FILES]);
/** Personal layers came after the last change of name, so no release ever read one under an older name. */
export const GLOBAL_DIR = PRODUCT_NAMES.at(-1);
export const GLOBAL_FILE = 'config.json';

const flavour = (platform) => (platform === 'win32' ? path.win32 : path.posix);

/**
 * The managed layer: one fixed path per operating system, in a directory only an administrator
 * can write. The model is Claude Code's managed settings file, whose locations were read from
 * https://code.claude.com/docs/en/managed-settings.md on 2026-12-08:
 * `/Library/Application Support/ClaudeCode/`, `/etc/claude-code/` and `C:\Program Files\ClaudeCode\`.
 * Emberdoor uses the sibling directory under the same parent. Nothing moves it: a session that
 * could point this path elsewhere could remove the one layer nobody is meant to override. The
 * Windows path is therefore the literal drive C, not %ProgramFiles%.
 */
export function managedConfigFile(platform = process.platform) {
  if (platform === 'darwin') return '/Library/Application Support/Emberdoor/managed-config.json';
  if (platform === 'win32') return 'C:\\Program Files\\Emberdoor\\managed-config.json';
  return '/etc/emberdoor/managed-config.json';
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

/** The directory, below a home, that holds what each session found at its start (lib/layer-session.mjs). */
export const RECORDS_DIR = 'layer-records';
/**
 * Where the session records live: `~/.local/state/emberdoor/layer-records`, on Windows
 * `AppData\\Local\\emberdoor\\layer-records` under the home directory. Outside every project, which an
 * agent writes freely, and moved by no variable but the home directory itself.
 */
export function sessionRecordsDir({ platform = process.platform, home = os.homedir() } = {}) {
  return platform === 'win32' ? path.win32.join(home, 'AppData', 'Local', GLOBAL_DIR, RECORDS_DIR) : path.posix.join(home, '.local', 'state', GLOBAL_DIR, RECORDS_DIR);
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
 * layer file (the global `emberdoor` directory, the managed directory): replacing one replaces the
 * file without naming it. `records` are the directories of the session records, which decide
 * whether a personal layer is believed: everything below one is gated like a layer file.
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
  return {
    files: list,
    dirs: [...new Set(list.map((f) => p.dirname(f.file)))],
    records: [...new Set(homes.map((home) => sessionRecordsDir({ platform, home })))],
  };
}

// A volume that folds names is the default on macOS and Windows and can be mounted on Linux, so
// names are folded on every platform (lib/fold-name.mjs): that only adds to what is protected.
// Windows also drops the dots and spaces that end a name, and `name::$DATA` is the file `name`.
const windowsName = (part) => (/^[A-Za-z]:$|^\.{1,2}$/.test(part) ? part : part.replace(/:.*$/, '').replace(/[. ]+$/, ''));
/** A path as the gates compare it: forward slashes, no trailing slash, names folded. */
export const comparableOn = (platform) => (p) => {
  const s = String(p).replace(/\\/g, '/').replace(/\/+$/, '');
  return foldName(platform === 'win32' ? s.split('/').map(windowsName).join('/') : s);
};
export const comparable = comparableOn(process.platform);

/** Where a write to `abs` really lands: its deepest existing ancestor resolved, dangling links followed. */
export const landing = (abs) => realPlace(abs) ?? path.resolve(abs);

export const identity = (file) => {
  try {
    const s = fs.statSync(file, { bigint: true });
    return s.ino ? `${s.dev}:${s.ino}` : null;
  } catch { return null; }
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LOCAL_TAILS = STATE_DIRS.map((state) => ({ state, tail: new RegExp(`(^|/)${escapeRe(state)}/+${escapeRe(LOCAL_FILE)}$`, 'i') }));
const RECORDS_TAIL = new RegExp(`(^|/)${escapeRe(GLOBAL_DIR)}/+${escapeRe(RECORDS_DIR)}(/|$)`, 'i');

/**
 * Is the absolute path `abs` a personal or managed layer file, or the directory that holds one?
 * `{ layer: "global" | "managed" | "local" | "record", file }` or null. Matched three ways, because a link
 * to a layer file, or a link in its place, is the file: by the path as written, by where a write
 * to it lands, and by device and inode (a hard link; the local file of the directories in
 * `governing`). `file` is the gated path, never text from the call, so it is safe to show in a reason.
 * `known`: `{ lands, id }` when the caller has already asked the disk where the path lands and what it is.
 */
export function personalLayerHit(abs, gated = gatedLayerFiles(), governing = [], known = null) {
  const written = comparable(path.resolve(abs));
  const lands = comparable(known ? known.lands : landing(abs));
  const local = (state) => ({ layer: 'local', file: `${state}/${LOCAL_FILE}` });
  const named = LOCAL_TAILS.find(({ tail }) => tail.test(written) || tail.test(lands));
  if (named) return local(named.state);
  const { records, entries } = spellingsOf(gated);
  const record = records.find(({ names }) => names.some((d) => [written, lands].some((p) => p === d || p.startsWith(`${d}/`))));
  if (record || RECORDS_TAIL.test(written) || RECORDS_TAIL.test(lands)) return { layer: 'record', file: record?.dir ?? `${GLOBAL_DIR}/${RECORDS_DIR}` };
  const id = known ? known.id : identity(abs);
  const linked = id && governing.flatMap((dir) => STATE_DIRS.map((state) => ({ state, file: path.join(dir, state, LOCAL_FILE) }))).find((f) => identity(f.file) === id);
  if (linked) return local(linked.state);
  return entries.find(({ names, at }) => names.includes(written) || names.includes(lands) || (id && id === at))?.entry ?? null;
}

const SPELLINGS = new WeakMap();
/** Every name of the gated files and directories, resolved on disk once per gatedLayerFiles() result. */
function spellingsOf(gated) {
  if (!SPELLINGS.has(gated)) {
    const both = (p) => [comparable(p), comparable(landing(p))];
    SPELLINGS.set(gated, {
      records: (gated.records ?? []).map((dir) => ({ dir, names: both(dir) })),
      entries: gated.files.map((entry) => ({ entry, names: [...both(entry.file), ...both(flavour(process.platform).dirname(entry.file))], at: identity(entry.file) })),
    });
  }
  return SPELLINGS.get(gated);
}

/** A tool's path with a leading `~` or `$HOME` replaced: a file tool may expand it, so the gate reads it both ways. */
export const expandHome = (file, home = os.homedir()) => String(file).replace(/^(?:~|\$HOME|\$\{HOME\}|%USERPROFILE%)(?=$|[\\/])/, () => home);

/**
 * Is `abs` a hard link to one of the configuration files of a governing directory, under another
 * name? The file's name when it is, else null. Only an existing file with more than one link is
 * compared.
 */
export function hardLinkedSwitchboard(abs, governing) {
  try {
    const s = fs.statSync(abs);
    if (!s.isFile() || s.nlink < 2) return null;
  } catch { return null; }
  const id = identity(abs);
  for (const dir of id ? governing : []) {
    for (const state of STATE_DIRS) {
      const name = SWITCHBOARD_FILE_NAMES.find((f) => identity(path.join(dir, state, f)) === id);
      if (name) return `${state}/${name}`;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ reading the layer files */

const exists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
/** The nearest directory at or above `dir` with a `.git` that is a repository: an empty `.git` directory is none, for git too. */
export function repositoryOf(dir) {
  for (let cur = dir; ; cur = path.dirname(cur)) {
    const at = path.join(cur, '.git');
    let stat = null;
    try { stat = fs.statSync(at); } catch { if (exists(at)) return cur; /* a link to nowhere: git is asked, and fails */ }
    if (stat && (!stat.isDirectory() || ['HEAD', 'objects', 'config', 'index'].some((f) => exists(path.join(at, f))))) return cur;
    if (path.dirname(cur) === cur) return null;
  }
}
