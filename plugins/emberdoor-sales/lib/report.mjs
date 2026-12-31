// Exit codes and reading, shared by this plugin's checks: 1 with at least one finding, also
// when something else was not measured; 2 with none and something not measured.
import fs from 'node:fs';
import path from 'node:path';

import { visibleLine, printJson } from './printable.mjs';
import { stateBase } from './state-folders.mjs';

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };

export function parseArgs(argv) {
  const out = { root: process.cwd(), json: false, unknown: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (['--root', '--on', '--export'].includes(a) && argv[i + 1] !== undefined) out[a.slice(2)] = argv[(i += 1)];
    else out.unknown.push(a);
  }
  return out;
}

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

/** `unmeasuredWins` is for the two checks published before that rule: with both, they still answer 2. */
export function finish({ findings, unmeasured, boundary, checked, ...more }, json, { unmeasuredWins = false } = {}) {
  const code = unmeasuredWins && unmeasured.length ? 2 : findings.length ? 1 : unmeasured.length ? 2 : 0;
  if (json) console.log(printJson({ code, checked, findings, unmeasured, ...more, boundary }));
  else {
    for (const f of findings) console.log(`finding: ${visibleLine(f)}`);
    for (const u of unmeasured) console.log(`could not measure: ${visibleLine(u)}`);
    console.log(`${checked} checked, ${findings.length} finding(s), ${unmeasured.length} not measured`);
    console.log(boundary);
  }
  return code;
}
