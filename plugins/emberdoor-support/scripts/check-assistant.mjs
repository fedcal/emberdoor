#!/usr/bin/env node
// May a customer-facing assistant go live? Checks its declaration; it does not run the assistant.
//
//   node check-assistant.mjs [--assistant assistant.json] [--root <project>]
//
// { "status": "draft" | "needs-eval" | "live", "classes": [], "policies": { "<class>": ["<file>"] },
// "escalation", "maxTurnsBeforeHuman", "disclosure", "actions": [ { "tool", "class" } ],
// "evalRun": { "id", "classes": [], "policies": { "<file>": "<sha256>" } } }
// Config support.assistant: { "policyBoundClasses": [], "maxTurnsBeforeHuman": 6 }.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { inProject, json } from '../lib/inputs.mjs';
import { isObject, isText, program, readJson } from '../lib/report.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: this reads the declaration and the recorded eval run. Whether the running assistant obeys it, and hands over, is for the eval and a person to show.';
const IRREVERSIBLE = /(?:^|_|-)(delete|remove|refund|pay|send|publish|post|transfer|cancel|reply|invite)(?:_|-|$)/i;

program(import.meta.url, ['assistant'], BOUNDARY, (args, out) => {
  const doc = json(args, out, args.assistant ?? 'assistant.json');
  const config = readJson(path.join(stateBase(args.root), 'config.json')).value?.support?.assistant;
  if (!Array.isArray(config?.policyBoundClasses) || !(config.maxTurnsBeforeHuman >= 1)) out.unmeasured.push('set support.assistant.policyBoundClasses and .maxTurnsBeforeHuman in config.json');
  if (!doc || out.unmeasured.length) return;
  if (!['draft', 'needs-eval', 'live'].includes(doc.status)) { out.unmeasured.push('"status" must be draft, needs-eval or live'); return; }
  const bound = config.policyBoundClasses;
  const files = new Set();
  for (const c of bound) {
    const list = doc.policies?.[c] ?? [];
    if (!list.length) out.findings.push(`class ${c}: no policy file to answer from`);
    for (const f of list) if (inProject(args.root, f)) files.add(f); else out.findings.push(`class ${c}: ${f} does not exist`);
  }
  if (!isText(doc.escalation)) out.findings.push('no escalation path to a person');
  if (!(doc.maxTurnsBeforeHuman >= 1) || doc.maxTurnsBeforeHuman > config.maxTurnsBeforeHuman) out.findings.push(`hands to a person after ${doc.maxTurnsBeforeHuman ?? 'no number of'} turns, the limit is ${config.maxTurnsBeforeHuman}`);
  for (const a of doc.actions ?? []) if (String(a.class).toLowerCase() === 'irreversible' || IRREVERSIBLE.test(a.tool ?? '')) out.findings.push(`the action ${a.tool} is irreversible and may not be given to the assistant`);
  const run = isObject(doc.evalRun) && isText(doc.evalRun.id) ? doc.evalRun : null;
  if (doc.status === 'live' && !run) out.findings.push('status is live with no eval run');
  if (doc.status === 'live' && !isText(doc.disclosure)) out.findings.push('status is live with no line telling the customer it is an automated assistant');
  if (!run) return;
  for (const c of bound) if (!run.classes?.includes(c)) out.findings.push(`the eval run ${run.id} does not cover ${c}`);
  for (const f of files) {
    const now = createHash('sha256').update(fs.readFileSync(path.resolve(args.root, f))).digest('hex');
    if (run.policies?.[f] !== now) out.findings.push(`${f} is not the file the eval run ${run.id} saw: the status is needs-eval`);
  }
});
