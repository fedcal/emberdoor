// Exit codes, arguments and files, shared by this plugin's checks: 1 with at least one finding,
// also when something else was not measured; 2 with none and something not measured.
import fs from 'node:fs';
import path from 'node:path';

import { startedDirectly } from './entry.mjs';
import { visibleLine, printJson } from './printable.mjs';

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isText = (v) => typeof v === 'string' && v.trim() !== '';
export const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
export const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export const today = () => new Date().toISOString().slice(0, 10);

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

/** `--name value` for the names listed, `--json`, `--root`; anything else is not measured. */
export function parseArgs(argv, names = []) {
  const out = { root: process.cwd(), json: false, unknown: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (['root', ...names].includes(a.slice(2)) && a.startsWith('--') && argv[i + 1] !== undefined) out[a.slice(2)] = argv[(i += 1)];
    else out.unknown.push(a);
  }
  return out;
}

/**
 * Runs a check as a program. `work(args, out)` fills out.findings, out.unmeasured and out.lines.
 * Whatever stops it is not measured: it is never read as "defects".
 */
export function program(moduleUrl, names, boundary, work) {
  if (!startedDirectly(moduleUrl)) return;
  const args = parseArgs(process.argv.slice(2), names);
  const out = { findings: [], unmeasured: args.unknown.map((a) => `unknown argument ${a}`), lines: [] };
  try {
    if (!out.unmeasured.length) work(args, out);
  } catch (e) {
    out.unmeasured.push(e.message);
  }
  const code = out.findings.length ? 1 : out.unmeasured.length ? 2 : 0;
  if (args.json) console.log(printJson({ code, ...out, boundary }));
  else {
    for (const l of out.lines) console.log(visibleLine(l));
    for (const f of out.findings) console.log(`finding: ${visibleLine(f)}`);
    for (const u of out.unmeasured) console.log(`could not measure: ${visibleLine(u)}`);
    console.log(`${out.findings.length} finding(s), ${out.unmeasured.length} not measured`);
    console.log(boundary);
  }
  process.exitCode = code;
}
