/**
 * The delivery keys that somebody set in a personal layer, to say that they do nothing (REQ-DELIV-008). Node standard library only.
 *
 *   personalKeys({ root, kernel, env }) -> [{ layer: 'local' | 'global', keys: [key] | null }]     null: the file could not be read
 *
 * Who approves, and whether the cycle is on, is one answer for the whole project. So lib/settings.mjs reads only the file that the project
 * shares, and nothing here changes that: a key found here is reported and never used. The values are not given, because they are of a person.
 *
 * The places are the ones of the kernel's configuration layers (docs/adr/0006): `config.local.json` beside the shared file, and one file for
 * all the projects of a person. No kernel that this version runs on reads them yet.
 */
import os from 'node:os';
import path from 'node:path';
import { PRODUCT_NAMES } from './names.mjs';
import { stateFiles } from './state-folders.mjs';

const NAMESPACE = 'delivery';
const LOCAL_FILE = 'config.local.json';

function globalFile(env, platform = process.platform) {
  const home = env.HOME ?? env.USERPROFILE ?? os.homedir();
  const isSet = (v) => typeof v === 'string' && path.isAbsolute(v);
  const base = platform === 'win32'
    ? (isSet(env.APPDATA) ? env.APPDATA : path.join(home, 'AppData', 'Roaming'))
    : (isSet(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : path.join(home, '.config'));
  return path.join(base, PRODUCT_NAMES.at(-1), 'config.json');
}

/** The keys under `delivery` in one text. */
function keysIn(text) {
  let value;
  try { value = JSON.parse(text)?.[NAMESPACE]; } catch { return null; }
  if (value === undefined) return [];
  const isSection = value !== null && typeof value === 'object' && !Array.isArray(value);
  return isSection ? Object.keys(value).map((k) => `${NAMESPACE}.${k}`) : [NAMESPACE];
}

function textOf(kernel, file) {
  try { return kernel.readPlain(file); } catch (err) { return err.code === 'ENOENT' || err.code === 'ENOTDIR' ? undefined : null; }
}

export function personalKeys({ root, kernel, env }) {
  const files = [...stateFiles(root, LOCAL_FILE).map((file) => ['local', file]), ['global', globalFile(env)]];
  return files.map(([layer, file]) => [layer, textOf(kernel, file)]).filter(([, text]) => text !== undefined)
    .map(([layer, text]) => ({ layer, keys: text === null ? null : keysIn(text) })).filter((x) => x.keys === null || x.keys.length);
}
