// Reads the `games` block of .emberdoor/config.json and the arguments of the scripts.
import fs from 'node:fs';
import path from 'node:path';

import { stateBase } from './state-folders.mjs';

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** { games } or { error }. No file is an empty block: each check says which setting it needs. */
export function readGames(root) {
  const file = path.join(stateBase(root), 'config.json');
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return e.code === 'ENOENT' ? { games: {} } : { error: `cannot be read (${e.message})` };
  }
  try {
    const value = JSON.parse(text.replace(/^\uFEFF/, ''));
    const games = isObject(value) ? value.games ?? {} : null;
    return isObject(games) ? { games } : { error: '"games" must be an object' };
  } catch (e) {
    return { error: `is not valid JSON (${e.message})` };
  }
}

/** Entries such as [{ line, reason }]: each needs its text and a written reason. */
export function reasoned(value, key) {
  if (value === undefined) return { entries: [] };
  const ok = Array.isArray(value)
    && value.every((e) => isObject(e) && typeof e[key] === 'string' && e[key].trim() && typeof e.reason === 'string' && e.reason.trim());
  return ok ? { entries: value } : { error: `must be a list of { "${key}": "...", "reason": "..." }, both written` };
}

/** `--name value` and `--flag`; bare words go to `_`. An unknown option is reported, never ignored. */
export function parseArgs(argv, { values = [], flags = [] }) {
  const out = { _: [], unknown: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) out._.push(a);
    else if (flags.includes(a.slice(2))) out[a.slice(2)] = true;
    else if (values.includes(a.slice(2)) && i + 1 < argv.length) out[a.slice(2)] = argv[(i += 1)];
    else out.unknown.push(a);
  }
  return out;
}
