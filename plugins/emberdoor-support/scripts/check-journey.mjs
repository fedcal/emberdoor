#!/usr/bin/env node
// Does each stage of a customer journey have an owning department, a metric and graded pain points?
//
//   node check-journey.mjs --departments <departments.json> [--journey journey.json] [--root <project>]
//
// { "segments": [ { "id", "stages": [ { "id", "owner", "metric", "touchpoints": [ { "name", "owner" } ],
// "pains": [ { "text", "evidence", "grade": "A".."E", "synthetic" } ] } ] } ] }
import path from 'node:path';
import { json } from '../lib/inputs.mjs';
import { program, readJson } from '../lib/report.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: this says each stage has an owner, a metric and graded evidence. It does not say the journey is what customers do.';

program(import.meta.url, ['journey', 'departments'], BOUNDARY, (args, out) => {
  const doc = json(args, out, args.journey ?? 'journey.json');
  if (!args.departments) out.unmeasured.push('no --departments register was given, so no owner can be checked');
  const register = args.departments ? json(args, out, args.departments) : null;
  const metrics = readJson(path.join(stateBase(args.root), 'registers', 'metric-registry.json'));
  if (!Array.isArray(metrics.value?.rows)) out.unmeasured.push('there is no metric registry to read the metric ids from');
  if (!doc || !register || out.unmeasured.length) return;
  const departments = new Set((register.departments ?? []).map((d) => d.id));
  const known = new Set(metrics.value.rows.map((r) => r?.id));
  const stages = (doc.segments ?? []).flatMap((s) => (s.stages ?? []).map((stage) => ({ ...stage, at: `${s.id}/${stage.id}` })));
  if (!stages.length) { out.unmeasured.push('the journey has no stage'); return; }
  for (const s of stages) {
    if (!departments.has(s.owner)) out.findings.push(`${s.at}: ${s.owner ? `"${s.owner}" is not a department of the register` : 'no owning department'}`);
    if (!known.has(s.metric)) out.findings.push(`${s.at}: the metric "${s.metric ?? ''}" is not in the registry`);
    for (const t of s.touchpoints ?? []) if (!departments.has(t.owner)) out.findings.push(`${s.at}: the touchpoint ${t.name} is owned by no department of the register`);
    for (const p of s.pains ?? []) {
      if (![undefined, true, false].includes(p.synthetic)) out.unmeasured.push(`${s.at}: "synthetic" is ${JSON.stringify(p.synthetic)}: say true or false`);
      else if (p.synthetic === true) out.findings.push(`${s.at}: the pain point "${p.text}" rests on synthetic input`);
      else if (!p.evidence || !/^[A-E]$/.test(p.grade ?? '')) out.findings.push(`${s.at}: the pain point "${p.text}" has no graded evidence`);
    }
  }
  out.lines.push(`${stages.length} stage(s)`);
});
