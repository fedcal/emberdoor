// What the sales checks read, and how each answers. 2 (could not measure) wins over 1.
import path from 'node:path';

import { parseCsv } from './csv.mjs';
import { startedDirectly } from './entry.mjs';
import { visibleLine, printJson } from './printable.mjs';
import { finish, isObject, readJson, salesConfig } from './report.mjs';
import fs from 'node:fs';

export const isText = (v) => typeof v === 'string' && v.trim() !== '';
export const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
export const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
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

/** `work(args, out, config)` fills out.findings and out.unmeasured. Whatever stops it answers 2. */
export function program(moduleUrl, names, boundary, work) {
  if (!startedDirectly(moduleUrl)) return;
  const args = { root: process.cwd(), json: false };
  const out = { findings: [], unmeasured: [], lines: [], boundary, checked: 0 };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].startsWith('--') ? argv[i].slice(2) : null;
    if (name === 'json' || (name === 'backtest' && names.includes(name))) args[name] = true;
    else if (['root', ...names].includes(name) && argv[i + 1] !== undefined) args[name] = argv[(i += 1)];
    else if (names.includes('_') && !name && !args._) args._ = argv[i];
    else out.unmeasured.push(`unknown argument ${argv[i]}`);
  }
  try {
    if (!out.unmeasured.length) work(args, out, salesConfig(args.root));
  } catch (e) {
    out.unmeasured.push(e.message);
  }
  if (!args.json) {
    if (out.document) console.log(printJson(out.document));
    for (const l of out.lines) console.log(visibleLine(l));
  }
  process.exitCode = finish(out, args.json);
}

export const registry = (stateDir) => new Set((readJson(path.join(stateDir, 'registers', 'metric-registry.json')).value?.rows ?? []).map((r) => r?.id));
