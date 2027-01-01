#!/usr/bin/env node
// Does each objective of the marketing plan have a metric, a baseline, a target and a date, and do the
// channel budgets add up?
//
//   node check-plan.mjs [--plan marketing/plan.json] [--segments marketing/segments.json] [--root <project>]
//
// { "period", "budget": { "amount", "currency" }, "objectives": [ { "id", "metric", "baseline":
// { "value", "on", "source" }, "target", "by" } ], "segments": [], "channels": [ { "id", "budget" } ] }
import path from 'node:path';
import fs from 'node:fs';
import { check, isDay, isNumber, isText } from '../lib/inputs.mjs';
import { stateBase } from '../lib/state-folders.mjs';

check(import.meta.url, {
  title: 'marketing plan',
  values: ['plan', 'segments'],
  notCovered: 'whether a target is reachable or a baseline was measured well.',
}, ({ args, root, config, json, found, missing }) => {
  const name = args.plan ?? config.paths?.plan ?? 'marketing/plan.json';
  const plan = json(name);
  if (!plan) return;
  if (!isText(plan.period) || !isNumber(plan.budget?.amount) || !isText(plan.budget.currency) || !Array.isArray(plan.objectives) || !plan.objectives.length || !Array.isArray(plan.channels) || !Array.isArray(plan.segments)) {
    missing(name, 'needs "period", "budget" { amount, currency }, "objectives", "segments" and "channels"'); return;
  }
  const registry = path.relative(root, path.join(stateBase(root), 'registers', 'metric-registry.json'));
  const metrics = fs.existsSync(path.join(root, registry)) ? json(registry) : null;
  if (!metrics) missing(registry, 'there is no metric registry to read the metric ids from');
  const known = new Set((metrics?.rows ?? []).map((r) => r?.id));
  for (const o of plan.objectives) {
    const b = o?.baseline;
    if (!isNumber(b?.value) || !isDay(b.on) || !isText(b.source)) found(o?.id, 'has no baseline with a value, a day and a source');
    if (!isNumber(o?.target) || !isDay(o.by)) found(o?.id, 'needs a target and a date');
    if (metrics && !known.has(o?.metric)) found(o?.id, `the metric "${o?.metric}" is not in the registry`);
  }
  const sum = plan.channels.reduce((s, c) => s + (isNumber(c?.budget) ? c.budget : NaN), 0);
  if (Number.isNaN(sum)) missing(name, 'a channel has no budget');
  else if (Math.abs(sum - plan.budget.amount) > 0.005) found(name, `the channel budgets sum to ${+sum.toFixed(2)}, the total is ${plan.budget.amount}`);
  const segments = plan.segments.length ? json(args.segments ?? config.paths?.segments ?? 'marketing/segments.json') : { segments: [] };
  if (!segments) return;
  const ids = new Set((segments.segments ?? []).map((s) => s?.id));
  for (const id of plan.segments) if (!ids.has(id)) found(name, `the segment "${id}" is not in the segment register`);
});
