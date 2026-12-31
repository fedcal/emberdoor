#!/usr/bin/env node
// Spend efficiency per channel from a saved export, with the attribution model written beside it.
//
//   node campaign-report.mjs --export <spend.csv> [--root <project>]
//   node campaign-report.mjs --check <report.json>
//
// marketing.report: { "attributionModel", "attributionModels": [], "columns": { "channel", "spend",
// "currency", "impressions", "clicks", "conversions" }, "metrics": { "spend", "ctr", "cpc", "cpa" } }
// where each metric is the id of a row of the metric registry.
import path from 'node:path';
import fs from 'node:fs';
import { check, isText } from '../lib/inputs.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const METRICS = ['spend', 'ctr', 'cpc', 'cpa'];
// A dot before groups of three digits is a thousands separator in one country and a decimal point in another.
const unreadable = (v) => v !== '' && (!/^-?\d+(\.\d+)?$/.test(v) || /^-?\d{1,3}(\.\d{3})+$/.test(v));

check(import.meta.url, {
  title: 'campaign report',
  values: ['export', 'check'],
  notCovered: 'how a platform counts, and what caused a sale. No connector is read.',
}, ({ args, root, config, json, csv, found, missing, note }) => {
  if (args.check) {
    const report = json(args.check);
    const models = config.report?.attributionModels;
    if (report && !isText(report.attributionModel)) found(args.check, 'names no attribution model');
    else if (report && !models?.length) missing('marketing.report.attributionModels', 'say which models a report may name');
    else if (report && !models.includes(report.attributionModel)) found(args.check, `the model "${report.attributionModel}" is not in marketing.report.attributionModels`);
    return;
  }
  const c = config.report ?? {};
  if (!args.export || !isText(c.attributionModel) || !c.attributionModels?.includes(c.attributionModel) || !c.columns?.spend || !c.columns.channel || !c.columns.currency) {
    missing('marketing.report', 'give --export, an attributionModel of the attributionModels list, and the columns channel, spend and currency'); return;
  }
  const registry = path.join(stateBase(root), 'registers', 'metric-registry.json');
  const known = new Set((fs.existsSync(registry) ? json(path.relative(root, registry))?.rows ?? [] : []).map((r) => r?.id));
  for (const m of METRICS) if (!known.has(c.metrics?.[m])) missing(`marketing.report.metrics.${m}`, 'must name a row of the metric registry');
  const rows = csv(args.export, [...new Set(Object.values(c.columns))]);
  if (!rows) return;
  const figures = ['spend', 'impressions', 'clicks', 'conversions'].map((k) => c.columns[k]).filter(Boolean);
  const bad = rows.flatMap((r, i) => figures.filter((column) => unreadable(r[column])).map((column) => `row ${i + 2}: ${column} "${r[column]}"`));
  if (bad.length) { missing(args.export, `not a number written one way only (1234.5): ${bad.join('; ')}`); return; }
  note(`attribution model: ${c.attributionModel}; source: ${args.export}`);
  const num = (r, k) => (c.columns[k] && r[c.columns[k]] !== '' ? Number(r[c.columns[k]]) : NaN);
  for (const [key, group] of Map.groupBy(rows, (r) => `${r[c.columns.channel]} (${r[c.columns.currency]})`)) {
    const total = (k) => group.reduce((s, r) => s + num(r, k), 0);
    const spend = total('spend');
    if (Number.isNaN(spend)) { missing(key, 'a row has no spend'); continue; }
    const per = (top, bottom) => (Number.isFinite(total(bottom)) && total(bottom) > 0 ? (top / total(bottom)).toFixed(4) : 'not measured');
    note(`${key}: ${c.metrics?.spend} ${spend.toFixed(2)}, ${c.metrics?.ctr} ${per(total('clicks'), 'impressions')}, ${c.metrics?.cpc} ${per(spend, 'clicks')}, ${c.metrics?.cpa} ${per(spend, 'conversions')}`);
  }
});
