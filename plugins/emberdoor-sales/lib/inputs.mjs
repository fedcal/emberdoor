// What the sales checks read, and how each answers (exit codes: check-program.mjs).
import fs from 'node:fs';
import path from 'node:path';

import { program as runProgram } from './check-program.mjs';
import { parseCsv } from './csv.mjs';
import { isDay, isNumber, isObject, isText } from './plain-values.mjs';
import { readJson, salesConfig } from './report.mjs';

export { isDay, isNumber, isText };
/**
 * An amount written as digits with a point. "1,000" or "" is not a number, and neither is "1.000":
 * a dot before groups of three digits separates thousands in one country and decimals in another.
 * `decimals: 3` says the currency has three, so the dot is a decimal point.
 */
export const amount = (s, { decimals } = {}) => (/^-?\d+(\.\d+)?$/.test(s ?? '') && (decimals === 3 || !/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) ? Number(s) : null);

/** The named file of `args`, read; null after saying why it could not be. */
export function file(args, out, name) {
  if (!isText(args[name])) { out.unmeasured.push(`no --${name} <file> was given`); return null; }
  try { return fs.readFileSync(path.resolve(args.root, args[name]), 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
    out.unmeasured.push(`${args[name]} ${e.code === 'ENOENT' ? 'does not exist' : 'cannot be read'}`);
    return null;
  }
}

export function json(args, out, name) {
  const text = file(args, out, name);
  if (text === null) return null;
  try {
    const value = JSON.parse(text);
    if (isObject(value)) return value;
  } catch { /* said below */ }
  out.unmeasured.push(`${args[name]} is not a JSON object`);
  return null;
}

export function csv(args, out, name, columns) {
  const text = file(args, out, name);
  if (text === null) return null;
  const table = parseCsv(text);
  const absent = table.error ? [] : columns.filter((c) => !table.header.includes(c));
  if (table.error) out.unmeasured.push(`${args[name]} ${table.error}`);
  else if (absent.length) out.unmeasured.push(`${args[name]} has no column ${absent.join(', ')}`);
  else if (!table.rows.length) out.unmeasured.push(`${args[name]} has no rows`);
  else return table.rows;
  return null;
}

/** `work(args, out, config)` fills out.findings and out.unmeasured. Whatever stops it is not measured. */
export const program = (moduleUrl, names, boundary, work) => runProgram(moduleUrl, names, boundary, (args, out) => work(args, out, salesConfig(args.root)), { checked: 0 });

export const registry = (stateDir) => new Set((readJson(path.join(stateDir, 'registers', 'metric-registry.json')).value?.rows ?? []).map((r) => r?.id));
