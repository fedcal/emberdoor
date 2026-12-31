#!/usr/bin/env node
// Does a report cite only conversions that are defined, and name the model behind each return figure?
//
//   node check-conversions.mjs <report.json> [--plan marketing/tracking-plan.json] [--root <project>]
//
// Plan: "conversions": [ { "name", "event", "source", "model", "window", "metric" } ].
// Report: { "figures": [ { "conversion", "kind": "count" | "return", "value", "model", "window" } ] }.
import { check, isText } from '../lib/inputs.mjs';

check(import.meta.url, {
  title: 'conversions',
  values: ['plan'],
  notCovered: 'whether a figure is right. No statistical mix model is fitted.',
}, ({ args, json, found, missing }) => {
  if (!args._[0]) { missing('report', 'no report was given'); return; }
  const report = json(args._[0]);
  const plan = json(args.plan ?? 'marketing/tracking-plan.json');
  if (!report || !plan) return;
  if (!Array.isArray(report.figures) || !report.figures.length || !Array.isArray(plan.conversions)) { missing(args._[0], 'the report needs "figures" and the plan needs "conversions"'); return; }
  const defined = new Map();
  for (const c of plan.conversions) {
    if (defined.has(c?.name)) found(c.name, 'is defined twice');
    defined.set(c?.name, c);
    const absent = ['event', 'source', 'model', 'window', 'metric'].filter((k) => !isText(String(c?.[k] ?? '')));
    if (absent.length) found(c?.name, `the definition lacks ${absent.join(', ')}`);
  }
  for (const f of report.figures) {
    if (!defined.has(f?.conversion)) found(f?.conversion, 'is cited and not defined');
    if (!['count', 'return'].includes(f?.kind)) missing(f?.conversion, `the kind ${JSON.stringify(f?.kind)} is not "count" or "return"`);
    if (f?.kind === 'return' && (!isText(f.model) || !isText(String(f.window ?? '')))) found(f.conversion, 'a return figure names no attribution model and window');
  }
});
