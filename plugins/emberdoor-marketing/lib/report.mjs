// Shared by the checks of this plugin (exit codes: check-report.mjs). Node standard library only.
import fs from 'node:fs';
import path from 'node:path';

import { createReport, defect, exitCode, note, printer, unmeasured } from './check-report.mjs';
import { isDay, isObject, today } from './plain-values.mjs';
import { visibleLine } from './printable.mjs';
import { stateBase, stateName } from './state-folders.mjs';

export { isDay, today };
export { createReport, defect, exitCode, note, unmeasured };
export const print = printer({ show: visibleLine, clean: 'the checks that ran passed.', limitKey: 'notCovered', limitLabel: 'Not covered' });

/**
 * `--name value` and `--flag`; the first bare word is the target. An option nobody knows, a missing
 * value, a day or a number that does not parse throws: a run that ignored it would look complete.
 */
export function parseArgs(argv, flags = [], values = []) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const name = a.slice(2);
    if (flags.includes(name)) out[name] = true;
    else if (values.includes(name) && argv[i + 1] !== undefined) out[name] = argv[(i += 1)];
    else throw new Error(`unknown option, or one with no value: ${a}`);
  }
  if (out.on !== undefined && !isDay(out.on)) throw new Error('--on takes a day written YYYY-MM-DD');
  if (out.duration !== undefined && !(Number(out.duration) > 0)) throw new Error('--duration takes a number of seconds');
  return out;
}

/** Runs a check as a program. Whatever stops it answers 2: it is never read as "defects". */
export function program(work) {
  try {
    process.exitCode = work();
  } catch (e) {
    process.stderr.write(`could not measure: ${visibleLine(e.message)}\n`);
    process.exitCode = 2;
  }
}

/**
 * A file named by a package file, kept inside the package folder. A link that leads outside is
 * refused too. Returns { file } or { error }.
 */
export function inside(dir, name) {
  if (typeof name !== 'string' || !name) return { error: 'no file name' };
  const file = path.resolve(dir, name);
  const escapes = (base, target) => {
    const rel = path.relative(base, target);
    return rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);
  };
  if (escapes(path.resolve(dir), file)) return { error: `${name} is outside the package folder` };
  if (!fs.existsSync(file)) return { error: `${name} does not exist` };
  if (escapes(fs.realpathSync(dir), fs.realpathSync(file))) return { error: `${name} is a link that leads outside the package folder` };
  if (!fs.statSync(file).isFile()) return { error: `${name} is not a file` };
  return { file };
}

export function readJson(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return value && typeof value === 'object' ? { value } : { error: 'not a JSON object' };
  } catch (e) {
    return { error: e.code === 'ENOENT' ? 'does not exist' : `cannot be read (${e.message})` };
  }
}

/** The `marketing` block of .emberdoor/config.json. A file that cannot be read is reported. */
export function readConfig(report, root) {
  const file = path.join(stateBase(root), 'config.json');
  if (!fs.existsSync(file)) return {};
  const r = readJson(file);
  if (r.error) { unmeasured(report, `${stateName(root)}/config.json`, r.error); return {}; }
  return typed(report, r.value.marketing ?? {});
}

const KEYS = JSON.parse(fs.readFileSync(new URL('../data/config-keys.json', import.meta.url), 'utf8')).keys;
const IS = {
  number: (v) => Number.isFinite(v),
  array: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
  object: isObject,
};

/** A setting of the wrong type is reported and left out: "360px" must not switch a measure off. */
function typed(report, block) {
  if (typeof block !== 'object' || Array.isArray(block)) { unmeasured(report, 'marketing', 'must be an object of settings'); return {}; }
  return Object.fromEntries(Object.entries(block).filter(([name, value]) => {
    const type = KEYS[name]?.type;
    if (!type || IS[type](value)) return true;
    unmeasured(report, `marketing.${name}`, `must be ${{ array: 'a list of texts', object: 'an object' }[type] ?? 'a number, without a unit'}`);
    return false;
  }));
}
