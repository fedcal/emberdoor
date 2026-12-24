#!/usr/bin/env node
/**
 * metric-compute — the value of a registered metric, from its raw export.
 *
 *   node metric-compute.mjs --metric <name> [--root <dir>] [--json]
 *
 * Exit 0 computed · 1 the registry is inconsistent about this metric · 2 not measured.
 * Run `emberdoor register check metric-registry` too: it judges the rows, this computes one of them.
 */
import fs from 'node:fs';
import path from 'node:path';
import { stateBase, stateName } from '../hooks/state-folders.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { computeMetric, parseCsv } from '../lib/metric.mjs';

const REGISTER = 'metric-registry';

/** The rows of `.emberdoor/registers/metric-registry.json` or `.csv`. */
export function registryRows(root) {
  const base = path.join(stateBase(root), 'registers', REGISTER);
  const found = ['.json', '.csv'].filter((ext) => fs.existsSync(base + ext));
  if (found.length !== 1) return { error: found.length ? `both ${REGISTER}.json and ${REGISTER}.csv exist` : `no ${stateName(root)}/registers/${REGISTER}.json or .csv` };
  const stat = fs.statSync(base + found[0]);
  if (!stat.isFile() || stat.size > 2_000_000) return { error: `the registry is not a file of at most 2000000 bytes` };
  const text = fs.readFileSync(base + found[0], 'utf8');
  if (found[0] === '.csv') {
    const csv = parseCsv(text);
    return csv.error ? { error: csv.error } : { rows: csv.rows.map((r) => Object.fromEntries(csv.header.map((h, i) => [h, r[i]]))) };
  }
  try {
    const rows = JSON.parse(text)?.rows;
    return Array.isArray(rows) && rows.every((r) => r && typeof r === 'object') ? { rows } : { error: 'the registry has no list of rows' };
  } catch { return { error: 'the registry is not valid JSON' }; }
}

export function run(argv) {
  const at = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1] ?? null; };
  const metric = at('--metric');
  if (!metric) return { code: 2, status: 'not measured', reason: 'usage: metric-compute.mjs --metric <name> [--root <dir>] [--json]' };
  try {
    const root = path.resolve(at('--root') ?? process.cwd());
    const registry = registryRows(root);
    if (registry.error) return { code: 2, status: 'not measured', reason: registry.error };
    return { metric, ...computeMetric(root, registry.rows.filter((r) => r.metric === metric)) };
  } catch (err) {
    return { metric, code: 2, status: 'not measured', reason: err.code || err.message };
  }
}

if (startedDirectly(import.meta.url)) {
  const r = run(process.argv.slice(2));
  // eslint-disable-next-line no-control-regex
  const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');
  if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify(r)}\n`);
  else if (r.code === 0) process.stdout.write(clean(`${r.metric} = ${r.value} ${r.unit}  (window ${r.window}, ${r.rows} rows of ${r.export}, sha256 ${r.sha256.slice(0, 12)})`) + '\n');
  else process.stdout.write(clean(`${r.metric ?? 'metric'}: ${r.status}: ${r.reason}`) + '\n');
  process.exitCode = r.code;
}
