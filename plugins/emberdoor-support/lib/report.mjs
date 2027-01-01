// Files, shared by this plugin's checks. Their arguments and exit codes: check-program.mjs.
import fs from 'node:fs';

export { program } from './check-program.mjs';
export { isDay, isNumber, isObject, isText, today } from './plain-values.mjs';

export function readText(file) {
  try { return { value: fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '') }; } catch (e) {
    return { error: e.code === 'ENOENT' ? 'does not exist' : `cannot be read (${e.code ?? e.message})` };
  }
}

export function readJson(file) {
  const got = readText(file);
  if (got.error) return got;
  try { return { value: JSON.parse(got.value) }; } catch { return { error: 'is not valid JSON' }; }
}
