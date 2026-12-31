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
 * Decision D34 ordered the work: a personal layer may switch gates off, so the gate on writes to
 * the layer files is the only barrier between an agent and switched-off gates, and it shipped
 * before the first line that reads one (test/config-layer-writes.test.mjs holds the
 * order). Three parts, in that order below:
 *
 *   1. the names, the paths and the test "is this path a layer file", which the guards import
 *      (hooks/guard-write.mjs, hooks/guard-bash.mjs through lib/switchboard-write.mjs);
 *   2. loadPersonalLayers(), the one place that reads a personal or managed layer file, from the
 *      same paths, so no file is read that the guards do not gate;
 *   3. resolveLayers(), the pure function that turns the layers into one configuration.
 *
 * This is the only module that spells the local file's name: every other one imports it.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { foldName } from './fold-name.mjs';
import { CATEGORY_IDS, levelsUnder } from './level-setting.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from './names.mjs';
import { newPlaces, realPlace } from './real-place.mjs';
import { runGit } from './safe-git.mjs';
import { stateBase, stateBases } from './state-folders.mjs';
import { LOCKS_KEY, getKey, hasKey, withKey, compareStrictness, looser } from './config-keys.mjs';

/** The state folder as a reason names it. The gates cover it under every name the product has had: STATE_DIRS. */
export const STATE_DIR = STATE_DIRS.at(-1);
export const TEAM_FILE = 'config.json';
export const LOCAL_FILE = 'config.local.json';
/** The files beside the team layer that only the team layer has: no personal variant is read. `decisions.jsonl` holds what a person decided, `rules.json` the project's own rules (lib/user-rules.mjs). */
export const TEAM_ONLY_FILES = Object.freeze(['overrides.json', 'approvals.json', 'decisions.jsonl', 'rules.json']);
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

/** The rules a person installed for every project, beside the global file (lib/user-rules.mjs). */
export const GLOBAL_RULES = 'rules.json';
export const globalRulesFile = (where) => path.join(path.dirname(globalConfigFile(where)), GLOBAL_RULES);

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
    for (const e of [env, {}]) add('global', p.join(p.dirname(globalConfigFile({ env: e, platform, home })), GLOBAL_RULES));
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

/** Where a write to `abs` really lands: its deepest existing ancestor resolved, dangling links followed. `seen`: newPlaces() shared by paths asked about together. */
export const landing = (abs, seen) => realPlace(abs, seen) ?? path.resolve(abs);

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
    const seen = newPlaces(); // most of them stand in the same few folders
    const both = (p) => [comparable(p), comparable(landing(p, seen))];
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
/**
 * Is the local file of `projectDir` tracked by git? "tracked", "untracked" or "unknown". A local
 * file is one person's, so a tracked one arrived with a clone or a commit and is not read
 * (maintainer decision 2026-12-08). git is started only when the file exists.
 *
 * Tracked means in the index or in the last commit, so taking it out of the index alone changes
 * nothing, and under any name that opens the same file: what git tracks beside the local file is
 * listed and compared by foldName() and by device and inode, because git itself folds ASCII only.
 * The repository asked is the one around the real `.emberdoor/`, which for a submodule is the
 * submodule. Everything that leaves a doubt is "unknown", and the file is not read: a `.emberdoor`
 * that is a symbolic link, and any failure of git inside a repository. Outside one nothing can be
 * tracked.
 */
const MAX_LISTING = 256 * 1024 * 1024;
export function localFileTracked(projectDir) {
  const base = stateBase(projectDir);
  let real;
  try {
    if (fs.lstatSync(base).isSymbolicLink()) return 'unknown';
    real = fs.realpathSync.native(base);
  } catch { return 'unknown'; }
  const top = repositoryOf(real);
  if (!top) return 'untracked';
  const local = path.relative(top, path.join(real, LOCAL_FILE)).split(path.sep).join('/');
  // Every tracked file as deep as the local one, whatever its name.
  const spec = `:(top,glob)${local.split('/').map(() => '*').join('/')}`;
  const ask = (...extra) => runGit(top, ['ls-files', '-z', '--full-name', ...extra, '--', spec], { maxBuffer: MAX_LISTING });
  let listed;
  try {
    listed = ask('--with-tree=HEAD');
  } catch (err) {
    if (!Number.isInteger(err.status)) return 'unknown'; // no git, or too slow
    try { listed = ask(); } catch { return 'unknown'; } // a repository with no commit yet has no HEAD
  }
  const id = identity(path.join(real, LOCAL_FILE));
  const stateDir = identity(real);
  const beside = new Map(); // each tracked directory, and whether it is the real `.emberdoor/`
  const isBeside = (dir) => { if (!beside.has(dir)) beside.set(dir, stateDir !== null && identity(path.join(top, dir)) === stateDir); return beside.get(dir); };
  const same = (name) => foldName(name) === foldName(local)
    || (id !== null && isBeside(path.posix.dirname(name)) && identity(path.join(top, name)) === id);
  return listed.split('\0').filter(Boolean).some(same) ? 'tracked' : 'untracked';
}

/** The name `dir` lists for the file that opens as `name`, or null when it lists none. */
function nameOnDisk(dir, name) {
  try {
    const all = fs.readdirSync(dir);
    if (all.includes(name)) return name;
    const id = identity(path.join(dir, name));
    return all.find((n) => foldName(n) === foldName(name) || (id !== null && identity(path.join(dir, n)) === id)) ?? null;
  } catch { return null; }
}

function readLayerFile(file, { followLinks }) {
  let stat;
  try { stat = fs.lstatSync(file); } catch (err) {
    return err.code === 'ENOENT' || err.code === 'ENOTDIR' ? { state: 'absent' } : { state: 'unreadable', reason: `cannot be read (${err.code})` };
  }
  // A linked local file is not read: its target is a path the write gate would have to know.
  if (stat.isSymbolicLink() && !followLinks) return { state: 'unreadable', reason: 'is a symbolic link, which is not followed for this layer' };
  let raw;
  let digest;
  try {
    const bytes = fs.readFileSync(file);
    digest = crypto.createHash('sha256').update(bytes).digest('hex');
    raw = JSON.parse(bytes.toString('utf8').replace(/^\ufeff/, '')); // some editors start a file with a byte order mark
  } catch (err) {
    if (err.code === 'ENOENT') return { state: stat.isSymbolicLink() ? 'unreadable' : 'absent', reason: 'is a link to a file that does not exist' };
    return { state: 'unreadable', reason: err instanceof SyntaxError ? 'is not valid JSON' : `cannot be read (${err.code})` };
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { state: 'unreadable', reason: 'must contain a JSON object' };
  return { state: 'ok', raw, digest };
}

/**
 * Read the managed, the global and the local layer file: one entry each, in that order,
 * `{ layer, label, file, state, reason?, raw?, digest?, note? }`. `state` is "absent", "ok", "unreadable" (the
 * file exists and contributes nothing) or "ignored" (a local file git tracks, or one git could
 * not answer for). Nothing is type-checked here: the caller applies the rules of the team file.
 *
 * The files read are exactly the ones the write gates guard: the paths come from the functions
 * above. `projectDir` is the OUTERMOST governing directory; no other local file is read.
 * The options exist for tests and for `emberdoor config show`; no hook passes any.
 */
export function loadPersonalLayers({ projectDir = null, env = process.env, platform = process.platform, home = os.homedir(), managedFile = managedConfigFile(platform), tracked = localFileTracked } = {}) {
  const out = [];
  out.push({ layer: 'managed', label: path.basename(managedFile), file: managedFile, ...readLayerFile(managedFile, { followLinks: true }) });
  // A variable that puts the global file inside the project would let the project be its own person.
  const moved = globalConfigFile({ env, platform, home });
  const inside = projectDir !== null && [moved, landing(moved)].some((f) => comparable(f).startsWith(`${comparable(landing(projectDir))}/`) || comparable(f).startsWith(`${comparable(projectDir)}/`));
  const globalFile = inside ? globalConfigFile({ env: {}, platform, home }) : moved;
  const note = inside && globalFile !== moved ? `${moved} is inside this project, so it is not read as the global file; ${globalFile} is` : null;
  out.push({ layer: 'global', label: `global ${GLOBAL_FILE}`, file: globalFile, ...(note ? { note } : {}), ...readLayerFile(globalFile, { followLinks: true }) });
  if (projectDir) {
    const base = stateBase(projectDir);
    const state = path.basename(base);
    const file = path.join(base, LOCAL_FILE);
    let entry = { layer: 'local', label: LOCAL_FILE, file, ...readLayerFile(file, { followLinks: false }) };
    if (entry.state !== 'absent') {
      const answer = tracked(projectDir);
      const spelled = nameOnDisk(base, LOCAL_FILE);
      // Each state folder of a level governs it, and none can be trusted more than another (lib/state-folders.mjs).
      if (stateBases(projectDir).length > 1) entry = { layer: 'local', label: LOCAL_FILE, file, state: 'ignored', tracked: null, reason: 'is not read: this project holds more than one state folder. Join them first' };
      else if (answer === 'tracked') entry = { layer: 'local', label: LOCAL_FILE, file, state: 'ignored', tracked: true, reason: `is tracked by git, so it is not read: a local file belongs to one person. Read it first: its values came with the repository. If they are yours, run \`git rm --cached ${state}/${LOCAL_FILE}\` yourself, in a terminal, and commit; if not, delete it` };
      else if (answer === 'unknown') entry = { layer: 'local', label: LOCAL_FILE, file, state: 'ignored', tracked: null, reason: `is not read: git could not say whether it is tracked, or ${state} is a symbolic link` };
      else if (spelled !== LOCAL_FILE) entry = { layer: 'local', label: LOCAL_FILE, file, state: 'ignored', tracked: null, reason: `is not read: the file in ${state} has another name that this file system treats as the same. Rename it to ${LOCAL_FILE} if it is yours` };
    }
    out.push(entry);
  }
  return out;
}

/* ------------------------------------------------------------------ resolution (pure) */

/** The layers a value can come from, lowest first. `managed` is above everything, locks included. */
export const LAYER_ORIGINS = Object.freeze(['default', 'global', 'team', 'local', 'managed']);
const PERSONAL = ['local', 'global'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const union = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];

/** An exempting list loosens the gate it belongs to, so a lock on the gate holds the list as well. */
const HELD_WITH = Object.freeze({
  'connectors.gate': ['connectors.toolClasses.read', 'connectors.toolClasses.local'],
  // ADR-0005, DEC-9: a level can soften what `enforcement` holds, and a flag what a level holds.
  enforcement: CATEGORY_IDS.map((id) => `securityLevels.${id}`),
  'securityLevels.fileWrites': ['readBeforeWrite'],
  'securityLevels.secrets': ['secretScan'],
  'securityLevels.connectors': ['connectors.gate', 'connectors.toolClasses.read', 'connectors.toolClasses.local'],
});

/** Every gate key locked at the team's value: what a team file that cannot be understood stands for. */
export const lockEveryGate = (registry) => registry.filter((e) => e.kind === 'gate').map((e) => ({ key: e.key, type: 'locked' }));

/**
 * The locks of the governing team files, per dotted key (ADR-0006 K3). `raw` is the value of the
 * reserved `locks` key of one team file. A lock is `"locked"` or `{ "min": VALUE }`; anything else,
 * and a `min` on a key that has no scalar order or names a value outside it, is reported and reads
 * as `"locked"`: a lock is never misread open. So is a `locks` that is not an object: the team
 * meant to lock something, and every gate key is held.
 *
 * A key is matched without regard to case, and `connectors` covers every key below it. A name that
 * matches nothing is reported and locks nothing.
 * @returns {{ locks: Array<{key: string, type: 'locked'|'min', value?: unknown}>, issues: string[] }}
 */
export function parseLocks(raw, registry, label = 'config.json') {
  const locks = [];
  const issues = [];
  if (raw === undefined) return { locks, issues };
  if (!isObject(raw)) {
    issues.push(`${label}: "${LOCKS_KEY}" must be an object mapping a key to "locked" or { "min": VALUE }, got ${JSON.stringify(raw)}: every gate setting is held at the team's value until it is corrected`);
    return { locks: lockEveryGate(registry), issues };
  }
  for (const [written, value] of Object.entries(raw)) {
    if (written.startsWith('_')) continue;
    const folded = written.toLowerCase();
    const entry = registry.find((e) => e.key.toLowerCase() === folded);
    const keys = entry ? [entry.key, ...(HELD_WITH[entry.key] ?? [])] : registry.map((e) => e.key).filter((k) => k.toLowerCase().startsWith(`${folded}.`));
    if (!keys.length) { issues.push(`${label}: "${LOCKS_KEY}" names "${written}", which is not a setting Emberdoor or an enabled plugin reads: it locks nothing`); continue; }
    if (entry && entry.key !== written) issues.push(`${label}: "${LOCKS_KEY}" names "${written}"; the setting is "${entry.key}", which it locks`);
    if (value === 'locked') { locks.push(...keys.map((key) => ({ key, type: 'locked' }))); continue; }
    const min = isObject(value) && Object.keys(value).length === 1 && Object.hasOwn(value, 'min') ? value.min : undefined;
    const scalarOrder = entry && entry.kind === 'gate' && (Array.isArray(entry.order) || entry.order === 'smaller' || entry.order === 'scale');
    const validMin = min !== undefined && scalarOrder
      && (Array.isArray(entry.order) ? entry.order.includes(min) : entry.order === 'smaller' ? typeof min === 'number' && Number.isFinite(min) : typeof min === 'string');
    if (validMin) {
      locks.push({ key: entry.key, type: 'min', value: min });
      if (entry.key === 'enforcement') locks.push(...Object.entries(levelsUnder(min)).map(([id, value]) => ({ key: `securityLevels.${id}`, type: 'min', value })));
      continue;
    }
    issues.push(`${label}: the lock on "${written}" must be "locked"${scalarOrder ? ' or { "min": VALUE } with a value the key accepts' : ''}, got ${JSON.stringify(value)}: it reads as "locked"`);
    locks.push(...keys.map((key) => ({ key, type: 'locked' })));
  }
  return { locks, issues };
}

/**
 * The strictest value of every gate key, for a managed file that exists and cannot be understood:
 * an administrator meant to impose something, and nobody can say what. Two keys are left out,
 * `lateral.enabled` and `lateralStrike`: they switch a way of working on, not a protection.
 * `only` limits it to the keys under one top-level setting.
 */
export function strictestValues(registry, team, only = null) {
  const lists = { 'zero-then-more': () => 0, 'more-entries': (v) => v, 'fewer-entries': () => [] };
  let out = {};
  for (const e of registry) {
    if (e.kind !== 'gate' || e.teamOnly || /^lateral/.test(e.key) || (only && !only.includes(e.key.split('.')[0]))) continue;
    const now = getKey(team, e.key);
    const value = Array.isArray(e.order) ? e.order[e.order.length - 1] : e.order === 'true' ? true : e.order === 'scale' ? 'unreadable-managed-file' : lists[e.order] ? lists[e.order](now) : now;
    if (value !== undefined) out = withKey(out, e.key, value);
  }
  return out;
}

/** The leaves a layer object sets outside the registry: `ns.key` for an object, else the top-level key. */
function extraLeaves(layer, covered) {
  const out = [];
  if (!isObject(layer)) return out;
  for (const [top, value] of Object.entries(layer)) {
    if (top.startsWith('_') || top === LOCKS_KEY || covered.has(top)) continue;
    if (isObject(value)) for (const sub of Object.keys(value)) out.push(`${top}.${sub}`);
    else out.push(top);
  }
  return out;
}

/**
 * Resolve the layers into one configuration (ADR-0006 K2 to K5, with the maintainer's decisions of
 * 2026-12-08). Pure: objects in, objects out; it reads no file.
 *
 * For every key the value in effect is the one from the nearest layer that sets it: local, else
 * team, else global, else the default. A team lock bounds a personal value: a gate key may be
 * stricter than the floor, never looser; a restricting list only grows; an exempting list and a
 * preference stay the team's. A key the team does not lock is free, `enforcement: "off"` included.
 * The managed layer is above all of it: a key it sets has that value, whatever anyone else says.
 *
 * @param {object} input
 * @param {ReadonlyArray<object>} input.registry   entries of lib/config-keys.mjs (kernel, plus plugin keys)
 * @param {object} input.team        the team position: a whole configuration, defaults included
 * @param {(key: string) => boolean} input.teamSets  does any governing team file set this key?
 * @param {Array<{key: string, type: string, value?: unknown}>} [input.locks]
 * @param {object|null} [input.global]   the values the global file sets, already type-checked
 * @param {object|null} [input.local]
 * @param {object|null} [input.managed]
 * @param {{scaleOrder?: string[]}} [input.ctx]
 * @returns {{ config: object, keys: Array<object> }} `keys` has one row per key: value, origin
 *   (one of LAYER_ORIGINS), lock ("free", "locked", "min"), loosened, refused[] and shadowed[].
 */
export function resolveLayers({ registry, team, teamSets, locks = [], global = null, local = null, managed = null, ctx = {} }) {
  const layers = { local: isObject(local) ? local : null, global: isObject(global) ? global : null };
  const top = isObject(managed) ? managed : null;
  const covered = new Set(registry.map((e) => e.key.split('.')[0]));
  const extras = [...new Set([layers.local, layers.global, top].flatMap((l) => extraLeaves(l, covered)))]
    .map((key) => ({ key, kind: 'preference', order: null, unknown: true }));
  let config = team;
  const keys = [];

  for (const entry of [...registry, ...extras]) {
    const { key } = entry;
    const teamValue = getKey(team, key);
    const sets = { local: hasKey(layers.local, key), global: hasKey(layers.global, key), team: Boolean(teamSets(key)) };
    const origin = entry.teamOnly ? (sets.team ? 'team' : 'default') : sets.local ? 'local' : sets.team ? 'team' : sets.global ? 'global' : 'default';
    const candidate = PERSONAL.includes(origin) ? getKey(layers[origin], key) : teamValue;
    const row = { key, kind: entry.kind, value: candidate, origin, lock: 'free', team: teamValue, loosened: false, refused: [], shadowed: [] };
    if (entry.unknown) row.unknown = true;
    if (entry.teamOnly) {
      const reason = entry.teamOnlyReason ?? 'a plugin reads its settings from the team file only';
      for (const layer of PERSONAL) if (sets[layer]) row.refused.push({ layer, value: getKey(layers[layer], key), reason });
      if (top && hasKey(top, key)) row.refused.push({ layer: 'managed', value: getKey(top, key), reason });
      keys.push(row);
      continue;
    }
    if (sets.global && origin !== 'global') row.shadowed.push({ layer: 'global', value: getKey(layers.global, key) });
    // D34: the team's file holds, also when it is the looser one. A clone can bring it, so the person is told.
    if (entry.kind === 'gate' && sets.global && origin === 'team' && looser(entry, teamValue, getKey(layers.global, key), ctx)) row.overruled = getKey(layers.global, key);

    const mine = locks.filter((l) => l.key === key);
    if (mine.length) {
      // Several locks on one key (nested governing directories): the strictest floor binds.
      const floors = mine.map((l) => (l.type === 'min' ? l.value : teamValue));
      const floor = floors.reduce((a, b) => (compareStrictness(entry, b, a, ctx) === 1 ? b : a));
      const onlyMin = mine.every((l) => l.type === 'min');
      row.lock = onlyMin ? 'min' : 'locked';
      row.floor = floor;
      if (PERSONAL.includes(origin)) {
        const refuse = (reason) => { row.refused.push({ layer: origin, value: candidate, reason }); };
        if (entry.order === 'more-entries') {
          row.value = union(teamValue, candidate);
          if (looser(entry, candidate, teamValue, ctx)) refuse('the team file locks this list: its entries stay, the personal ones are added');
          row.origin = same(row.value, teamValue) ? 'team' : origin;
        } else if (entry.kind !== 'gate' || entry.order === 'fewer-entries') {
          if (!same(candidate, teamValue)) { refuse('locked by the team file'); row.value = teamValue; row.origin = 'team'; }
        } else if (looser(entry, candidate, floor, ctx)) {
          refuse(row.lock === 'min' ? `the team file locks it at a minimum of ${JSON.stringify(floor)}` : 'locked by the team file');
          row.value = floor;
          row.origin = 'team';
        }
      }
    }
    if (PERSONAL.includes(row.origin) && looser(entry, row.value, teamValue, ctx)) row.loosened = true;

    if (top && hasKey(top, key)) {
      const forced = getKey(top, key);
      if (PERSONAL.includes(row.origin) && !same(row.value, forced)) row.refused.push({ layer: row.origin, value: row.value, reason: 'set by the managed file' });
      else if (row.origin === 'team' && sets.team && !same(row.value, forced)) row.shadowed.push({ layer: 'team', value: row.value });
      row.value = forced;
      row.origin = 'managed';
      delete row.overruled;
      row.lock = 'managed';
      row.loosened = looser(entry, forced, teamValue, ctx);
    }

    if (!same(row.value, teamValue)) config = withKey(config, key, row.value);
    keys.push(row);
  }
  return { config, keys };
}
