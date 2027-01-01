// Reading, shared by this plugin's checks. Their arguments and exit codes: check-program.mjs.
import fs from 'node:fs';
import path from 'node:path';

import { isObject } from './plain-values.mjs';
import { stateBase } from './state-folders.mjs';

export { isObject };
export const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };

/** { value } or { error }. */
export function readJson(file) {
  try { return { value: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) }; } catch (e) {
    return { error: e.code === 'ENOENT' ? 'does not exist' : `cannot be read (${e.message})` };
  }
}

/** The settings object of .emberdoor/config.json, or {} when there is none. */
export function salesConfig(root) {
  const got = readJson(path.join(stateBase(root), 'config.json'));
  return isObject(got.value?.sales) ? got.value.sales : {};
}
