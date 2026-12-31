/**
 * The record of emberdoor-office after the plugin was switched off (ROADMAP M66: disabling it leaves no event
 * file). A plugin that is off runs nothing, so it cannot tidy up after itself: the kernel does it at the start of
 * the next session.
 *
 * There is one record for all the projects of a person, and the plugin can be on in one and off in another. So
 * the record goes only when no settings file switches the plugin on: the person's, the machine's, and those of every
 * project Claude Code has a note of. One file that is there and cannot be read, and everything stays.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { isOwnPluginKey, ownPlugin } from './names.mjs';
import { officeRecords } from './office-record.mjs';
import { settingsFiles } from './renamed-rules.mjs';

/** Where Claude Code keeps the data of a plugin given with `--plugin-dir`, which no settings file names. */
const INLINE = /^emberdoor-office-inline$/;
const MAX_BYTES = 32_000_000;

/** The JSON object in a file, null when there is no such file. It throws for anything else: then nothing is known. */
function objectIn(file) {
  let text;
  try {
    if (fs.statSync(file).size > MAX_BYTES) throw new Error('too large');
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw err;
  }
  const value = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
  return value;
}

const isOffice = (key) => isOwnPluginKey(key) && ownPlugin(key.split('@')[0]) === 'office';
const switchesOn = (settings) => Object.entries(settings?.enabledPlugins ?? {}).some(([key, on]) => isOffice(key) && Boolean(on));

/** Is the plugin on anywhere? Also true when that cannot be told. */
export function officeMayBeOn({ root, env = process.env, home = os.homedir(), managedDirs } = {}) {
  try {
    const notes = objectIn(path.join(env.CLAUDE_CONFIG_DIR || home, '.claude.json'));
    if (!notes) return true; // without the list of the projects, nobody knows where else it is on
    const configDirs = [env.CLAUDE_CONFIG_DIR || path.join(home, '.claude')];
    const files = [root, ...Object.keys(notes.projects ?? {})].flatMap((cwd) => settingsFiles({ cwd, configDirs, ...(managedDirs && { managedDirs }) }));
    return [...new Set(files)].some((file) => switchesOn(objectIn(file)));
  } catch { return true; }
}

/** Removes the record when the plugin is off everywhere. Returns the files removed. */
export function forgetSwitchedOffOffice(where = {}) {
  const files = officeRecords(where).filter((f) => !INLINE.test(path.basename(path.dirname(f))));
  if (files.length === 0 || officeMayBeOn(where)) return [];
  return files.filter((file) => { try { fs.rmSync(file); return true; } catch { return false; } });
}
