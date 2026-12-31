#!/usr/bin/env node
// Does each step the customer sees name who does the work and what happens when it fails?
//
//   node check-blueprint.mjs [--blueprint blueprint.json] [--root <project>]
//
// { "steps": [ { "id", "stage", "owner", "system", "failure", "cover": "<macro file> | runbook:<slug>" } ] }
import path from 'node:path';
import { inProject, json } from '../lib/inputs.mjs';
import { program } from '../lib/report.mjs';
import { stateName } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: the macro or runbook that covers a failure exists. Whether it works is not tested.';

program(import.meta.url, ['blueprint'], BOUNDARY, (args, out) => {
  const doc = json(args, out, args.blueprint ?? 'blueprint.json');
  if (!doc) return;
  if (!Array.isArray(doc.steps) || !doc.steps.length) { out.unmeasured.push('the blueprint has no "steps"'); return; }
  for (const s of doc.steps) {
    for (const k of ['stage', 'owner', 'system']) if (!s?.[k]) out.findings.push(`${s?.id}: no ${k}`);
    if (!s?.failure) { out.findings.push(`${s?.id}: no failure path`); continue; }
    const runbook = /^runbook:([a-z0-9-]+)$/.exec(s.cover ?? '')?.[1];
    const file = runbook ? path.join(stateName(args.root), 'runbooks', `${runbook}.md`) : s.cover;
    if (!inProject(args.root, file)) out.findings.push(`${s.id}: the failure path is covered by "${s.cover ?? ''}", which does not exist`);
  }
  out.lines.push(`${doc.steps.length} step(s)`);
});
