#!/usr/bin/env node
// A health score per account whose every component and weight can be read.
//
//   node health-score.mjs --accounts <export.csv> --weights <weights.json> [--root <project>] [--json]
//
// weights.json: { "version", "total": 100, "atRiskBelow": 60, "components": [ { "column", "metric", "weight" } ] }.
// "metric" is the id of a row of the metric registry; each column holds 0 to 100. Exit 0 no account under
// the threshold, 1 at least one, 2 could not measure (and then no score is printed).
import path from 'node:path';
import { parseCsv } from '../lib/csv.mjs';
import { isNumber, isObject, isText, program, readJson, readText } from '../lib/report.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: a score is the weighted mean of the values in your export with your weights. It predicts nothing that you have not tested against what happened.';

function weightProblems(w) {
  if (!isObject(w) || !isText(w.version) || !isNumber(w.total) || !isNumber(w.atRiskBelow) || !Array.isArray(w.components) || !w.components.length) return ['the weights need "version", "total", "atRiskBelow" and "components"'];
  if (!w.components.every((c) => isObject(c) && isText(c.column) && isText(c.metric) && isNumber(c.weight) && c.weight >= 0)) return ['each component needs "column", "metric" and a "weight" of 0 or more'];
  const sum = w.components.reduce((s, c) => s + c.weight, 0);
  return Math.abs(sum - w.total) > 1e-9 || !(w.total > 0) ? [`the weights sum to ${+sum.toFixed(6)}, "total" says ${w.total}`] : [];
}

program(import.meta.url, ['accounts', 'weights'], BOUNDARY, (args, out) => {
  if (!isText(args.accounts) || !isText(args.weights)) { out.unmeasured.push('both --accounts and --weights are needed'); return; }
  const w = readJson(path.resolve(args.root, args.weights));
  out.unmeasured.push(...(w.error ? [`${args.weights} ${w.error}`] : weightProblems(w.value)));
  if (out.unmeasured.length) return;
  const registry = readJson(path.join(stateBase(args.root), 'registers', 'metric-registry.json'));
  if (!Array.isArray(registry.value?.rows)) { out.unmeasured.push('there is no metric registry (registers/metric-registry.json), so no component can be traced to a definition'); return; }
  const defined = new Set(registry.value.rows.map((r) => r?.id));
  for (const c of w.value.components) if (!defined.has(c.metric)) out.unmeasured.push(`component ${c.column}: the metric "${c.metric}" is not in the registry`);
  const text = readText(path.resolve(args.root, args.accounts));
  const csv = text.error ? text : parseCsv(text.value);
  if (csv.error) { out.unmeasured.push(`${args.accounts} ${csv.error}`); return; }
  for (const column of ['account', ...w.value.components.map((c) => c.column)]) if (!csv.header.includes(column)) out.unmeasured.push(`${args.accounts} has no column ${column}`);
  if (!csv.rows.length) out.unmeasured.push(`${args.accounts} has no accounts`);
  if (out.unmeasured.length) return;
  const scored = csv.rows.map((r) => {
    const parts = w.value.components.map((c) => ({ ...c, value: r[c.column] === '' ? NaN : Number(r[c.column]) }));
    for (const p of parts) if (!(p.value >= 0 && p.value <= 100)) out.unmeasured.push(`account ${r.account}: ${p.column} is not a number from 0 to 100`);
    return { account: r.account, parts, score: parts.reduce((s, p) => s + p.value * p.weight, 0) / w.value.total };
  });
  if (out.unmeasured.length) return;
  out.lines.push(`weights version ${w.value.version}`);
  for (const s of scored) {
    out.lines.push(`${s.account}: ${+s.score.toFixed(2)} = ${s.parts.map((p) => `${p.column} ${p.value} x ${p.weight}`).join(' + ')} / ${w.value.total}`);
    if (s.score < w.value.atRiskBelow) out.findings.push(`${s.account}: ${+s.score.toFixed(2)} is under ${w.value.atRiskBelow}`);
  }
});
