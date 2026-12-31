#!/usr/bin/env node
// Do the analytics calls in the code match the tracking plan?
//
//   node tracking-check.mjs --source <folder> [--plan marketing/tracking-plan.json] [--root <project>]
//
// Plan: "events": [ { "name", "properties": [], "consent", "owner" } ].
// marketing.tracking: { "calls": ["track(", "gtag('event',"], "personalData": ["email"] }: how a call
// begins in your code, and the property names that are personal data.
import fs from 'node:fs';
import path from 'node:path';
import { check, isText } from '../lib/inputs.mjs';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.name !== 'node_modules' && !e.name.startsWith('.'))
  .flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.(html?|[cm]?[jt]sx?|vue|svelte|astro)$/i.test(e.name) ? [path.join(d, e.name)] : []));

check(import.meta.url, {
  title: 'tracking plan',
  values: ['source', 'plan'],
  notCovered: 'calls built at run time, names held in variables, and properties passed as a variable.',
}, ({ args, root, config, json, found, missing }) => {
  const plan = json(args.plan ?? 'marketing/tracking-plan.json');
  const { calls, personalData } = config.tracking ?? {};
  if (!calls?.length || !personalData) { missing('marketing.tracking', 'say how a call begins ("calls") and which names are personal ("personalData")'); return; }
  let sources = [];
  try { sources = files(path.resolve(root, args.source ?? '.')); } catch { /* said below */ }
  if (!sources.length) missing(args.source ?? '.', 'holds no page or source file');
  if (!plan || !sources.length) return;
  if (!Array.isArray(plan.events)) { missing('plan', 'has no "events"'); return; }
  const personal = new Set(personalData.map((p) => p.toLowerCase()));
  const planned = new Map(plan.events.map((e) => [e?.name, e]));
  for (const e of plan.events) {
    if (!isText(e?.name) || !isText(e.consent) || !isText(e.owner)) found(e?.name, 'an event needs a name, a consent category and an owner');
    for (const p of e?.properties ?? []) if (personal.has(String(p).toLowerCase())) found(e.name, `the property ${p} is personal data`);
  }
  const call = new RegExp(`(?:${calls.map(escape).join('|')})\\s*['"\`]([^'"\`]+)['"\`](?:\\s*,\\s*\\{([^{}]*)\\})?`, 'g');
  const emitted = new Set();
  for (const file of sources) {
    for (const [, name, body] of fs.readFileSync(file, 'utf8').matchAll(call)) {
      emitted.add(name);
      const at = `${path.relative(root, file)}: ${name}`;
      if (!planned.has(name)) found(at, 'is emitted and not in the plan');
      for (const [, key] of (body ?? '').matchAll(/(?:^|,)\s*['"]?([A-Za-z_]\w*)/g)) if (personal.has(key.toLowerCase())) found(at, `sends ${key}, which is personal data`);
    }
  }
  for (const name of planned.keys()) if (!emitted.has(name)) found(name, 'is in the plan and never emitted');
});
