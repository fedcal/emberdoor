/**
 * The record of emberdoor-office after the plugin was switched off (ROADMAP M66). A plugin that is off runs
 * nothing, so it cannot tidy up after itself: the kernel does it, at the start of a session.
 *
 * The record is one for all the projects of a person, and nothing brings it back. The kernel cannot see every
 * way in which a plugin is on (`--settings`, a device profile, a subfolder), so it deletes only when all of this holds:
 *   1. the person's own settings say `false` for the exact key of the plugin that wrote this record;
 *   2. every other place that can be looked at was looked at, and none switches an office on;
 *   3. an earlier session told the person, at least WAIT_MS ago, and the record is as it was then.
 * In any doubt the record stays, and the person is told once. A plugin that is gone from the list of the installed
 * ones is a doubt too: Claude Code deletes the data by itself, unless the person asked for `--keep-data`.
 *
 * The note of what was seen is in the kernel's own data folder. Without that folder nothing is said or deleted.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ownPlugin } from './names.mjs';
import { officeRecords } from './office-record.mjs';
import { managedSettingsDirs, settingsFiles } from './renamed-rules.mjs';

export const WAIT_MS = 7 * 86_400_000;
/** Where Claude Code keeps the data of a plugin given with `--plugin-dir`, which no settings file names. */
const INLINE = 'emberdoor-office-inline';
const MAX_BYTES = 32_000_000;
const NOTE = 'office-record.json';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isAbsent = (err) => err.code === 'ENOENT' || err.code === 'ENOTDIR';
const isThere = (file) => { try { fs.lstatSync(file); return true; } catch (err) { if (isAbsent(err)) return false; throw err; } };

/** The JSON object in a file, null when there is no such file. It throws for anything else: then nothing is known. */
function objectIn(file) {
  let text;
  try {
    if (fs.statSync(file).size > MAX_BYTES) throw new Error('too large');
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    // A link that leads nowhere is not a missing file: what it led to may be on a disk that is not here.
    if (isAbsent(err) && !isThere(file) && !(isThere(path.dirname(file)) && !fs.existsSync(path.dirname(file)))) return null;
    throw err;
  }
  const value = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!isObject(value)) throw new Error('not an object');
  return value;
}

/** What a settings file says of each office, by key. It throws for a shape that is not known. */
function officesIn(file) {
  const enabled = objectIn(file)?.enabledPlugins;
  if (enabled === undefined) return [];
  if (!isObject(enabled)) throw new Error('not an object');
  return Object.entries(enabled).filter(([key]) => ownPlugin(key.split('@')[0]) === 'office');
}

/** Folders that must be there and must be listable, or a settings file in them would be missed. */
function mustList(dirs, { mayBeAbsent }) {
  for (const dir of dirs) {
    try { fs.readdirSync(dir); } catch (err) { if (!(mayBeAbsent && err.code === 'ENOENT' && !isThere(dir))) throw err; }
  }
}

const dataFolderOf = (key) => key.replace(/[^A-Za-z0-9_-]/g, '-');

/** `{ on, doubt, off }`: an office is on somewhere, something could not be told, and the data folders of those switched off. */
export function officeSwitches({ root, env = process.env, home = os.homedir(), managedDirs = managedSettingsDirs() } = {}) {
  const found = { on: false, doubt: false, off: new Set() };
  const attempt = (look) => { try { return look(); } catch { found.doubt = true; return null; } };
  const configDir = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  // A shared folder of plugins also serves people and configurations that are not looked at here.
  if (env.CLAUDE_CODE_PLUGIN_CACHE_DIR || !path.isAbsolute(configDir)) found.doubt = true;

  const projects = attempt(() => {
    const listed = objectIn(path.join(env.CLAUDE_CONFIG_DIR || home, '.claude.json'))?.projects;
    if (!isObject(listed)) throw new Error('no list of the projects');
    return Object.keys(listed);
  }) ?? [];
  attempt(() => mustList(projects, { mayBeAbsent: false }));
  attempt(() => mustList(managedDirs.map((dir) => path.join(dir, 'managed-settings.d')), { mayBeAbsent: true }));

  const own = path.join(configDir, 'settings.json');
  const files = new Set([own, path.join(configDir, 'remote-settings.json')]);
  for (const cwd of [root, ...projects]) for (const file of attempt(() => settingsFiles({ cwd, configDirs: [configDir], managedDirs })) ?? []) files.add(file);
  for (const file of files) {
    for (const [key, value] of attempt(() => officesIn(file)) ?? []) {
      if (value === true) found.on = true;
      else if (value !== false) found.doubt = true;
      else if (file === own) found.off.add(dataFolderOf(key));
    }
  }
  return found;
}

/** Size and time of the files, or null when one of them cannot be looked at. */
function printOf(files) {
  try { return files.map((file) => { const { size, mtimeMs } = fs.lstatSync(file); return `${path.basename(file)}:${size}:${mtimeMs}`; }).sort().join(' '); } catch { return null; }
}

const BY_HAND = '`emberdoor uninstall` lists it, with the rest of what Emberdoor would remove; to remove only the record, delete that folder.';
const SAY = {
  told: (folder, day) => `Emberdoor: the agent office (emberdoor-office) is switched off in your settings, and its record of your sessions is still in ${folder}. Emberdoor deletes that record at the start of a session after ${day}, unless something writes in it before then. To keep it, copy the folder. ${BY_HAND}`,
  doubt: (folder) => `Emberdoor: there is a record of the agent office (emberdoor-office) in ${folder}, and Emberdoor cannot tell whether that plugin is off everywhere, so it keeps the record. If you no longer use the office: ${BY_HAND}`,
  grew: (folder) => `Emberdoor: the agent office (emberdoor-office) is switched off in your settings, but something wrote in its record since Emberdoor said that it would delete it, so it keeps the record, in ${folder}. If you no longer use the office: ${BY_HAND}`,
  deleted: (folder) => `Emberdoor: the record of the agent office (emberdoor-office) was deleted from ${folder}: the plugin is switched off in your settings, and nothing had written in the record since Emberdoor told you. \`emberdoor uninstall\` lists what is left of Emberdoor.`,
  partly: (folder) => `Emberdoor: the record of the agent office (emberdoor-office) could not be deleted from ${folder}. ${BY_HAND}`,
};

/** What happens to the record in one folder: the note to keep of it, and the sentence for the person. */
function decide({ folder, files, before, switches, session, now }) {
  const name = path.basename(folder);
  if (switches.on) return { note: null };
  if (before?.state === 'grew') return { note: before };
  if (switches.doubt || !switches.off.has(name)) return before?.state === 'doubt' ? { note: before } : { note: { state: 'doubt' }, say: SAY.doubt(folder) };
  const print = printOf(files);
  if (print === null) return { note: before };
  if (before?.state !== 'told') return { note: { state: 'told', print, at: now, session }, say: SAY.told(folder, new Date(now + WAIT_MS).toISOString().slice(0, 10)) };
  if (before.print !== print) return { note: { state: 'grew' }, say: SAY.grew(folder) };
  if (before.session === session || !(now - before.at >= WAIT_MS)) return { note: before };
  return { note: null, remove: true };
}

function readNotes(file) {
  try { const notes = objectIn(file); return isObject(notes) ? notes : {}; } catch { return {}; }
}

function writeNotes(file, notes) {
  const part = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(part, `${JSON.stringify(notes)}\n`, { flag: 'wx', mode: 0o600 });
    fs.renameSync(part, file);
    return true;
  } catch { try { fs.rmSync(part, { force: true }); } catch { /* nothing was written */ } return false; }
}

/**
 * Looks at the record at the start of a session. Returns the sentences for the person, most often none.
 * `where` is `{ root, session, env, home, managedDirs, now }`.
 */
export function tidySwitchedOffOffice(where = {}) {
  const { env = process.env, session = null, now = Date.now() } = where;
  const data = env.CLAUDE_PLUGIN_DATA;
  if (!data || !path.isAbsolute(data) || !session) return [];
  const records = Map.groupBy(officeRecords({ env, home: where.home }), (file) => path.dirname(file));
  for (const folder of [...records.keys()]) if (path.basename(folder) === INLINE) records.delete(folder);
  const file = path.join(data, NOTE);
  if (records.size === 0 && !fs.existsSync(file)) return [];

  const before = readNotes(file);
  const switches = records.size ? officeSwitches({ ...where, env }) : null;
  const made = [...records].map(([folder, files]) => ({ folder, files, ...decide({ folder, files, before: isObject(before[folder]) ? before[folder] : null, switches, session, now }) }));
  const notes = Object.fromEntries(made.filter((m) => m.note).map((m) => [m.folder, m.note]));
  // Without its note the same sentence would come back at every start, and a deletion would have had no warning.
  if (JSON.stringify(notes) !== JSON.stringify(before) && !writeNotes(file, notes)) return [];
  return made.flatMap(({ folder, files, remove, say }) => {
    if (!remove) return say ? [say] : [];
    if (printOf(files) !== before[folder].print) return [];
    const left = files.filter((f) => { try { fs.rmSync(f); return false; } catch { return true; } });
    return [left.length ? SAY.partly(folder) : SAY.deleted(folder)];
  });
}
