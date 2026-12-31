#!/usr/bin/env node
// May a customer-facing assistant go live? Checks its declaration; it does not run the assistant.
//
//   node check-assistant.mjs [--assistant assistant.json] [--root <project>]
//
// { "status": "draft" | "needs-eval" | "live", "classes": [], "policies": { "<class>": ["<file>"] },
// "escalation", "maxTurnsBeforeHuman", "disclosure", "actions": [ { "tool", "class" } ],
// "evalRun": { "id", "classes": [], "policies": { "<file>": "<sha256>" },
//              "conversations": [ { "id", "messages": [ { "from": "customer" | "assistant" | "person", "handover"?: true } ] } ] } }
//
// The handover is judged on what the eval recorded, not on the number declared: in every conversation the assistant
// answers at most `maxTurnsBeforeHuman` customer messages before it hands over, and is silent afterwards. A live
// assistant needs one conversation that reaches the limit.
// Config support.assistant: { "policyBoundClasses": [], "maxTurnsBeforeHuman": 6 }.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { inProject, json } from '../lib/inputs.mjs';
import { isObject, isText, program, readJson } from '../lib/report.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: this reads the declaration and the recorded eval run. Whether the running assistant obeys it, and hands over, is for the eval and a person to show.';
const FROM = ['customer', 'assistant', 'person'];

/** The turns of one recorded conversation: how many were answered before the handover, or null when it cannot be read. */
function turnsOf(messages) {
  if (!Array.isArray(messages) || !messages.length || !messages.every((m) => FROM.includes(m?.from))) return null;
  const at = messages.findIndex((m) => m.from === 'assistant' && m.handover === true);
  const before = at < 0 ? messages : messages.slice(0, at);
  return {
    handed: at >= 0,
    customer: before.filter((m) => m.from === 'customer').length,
    answered: before.filter((m, i) => m.from === 'customer' && before[i + 1]?.from === 'assistant').length,
    spokeAgain: at >= 0 && messages.slice(at + 1).some((m) => m.from === 'assistant'),
  };
}

function checkHandover(out, run, limit, live) {
  const conversations = Array.isArray(run.conversations) ? run.conversations : [];
  if (!conversations.length) { if (live) out.findings.push(`the eval run ${run.id} records no conversation, so no handover is shown`); return; }
  let reached = false;
  conversations.forEach((c, i) => {
    const name = `conversation ${c?.id ?? i + 1}`;
    const t = turnsOf(c?.messages);
    if (!t) { out.unmeasured.push(`${name}: its messages cannot be read; each needs "from": ${FROM.join(', ')}`); return; }
    if (t.answered > limit) out.findings.push(t.handed
      ? `${name}: the assistant answered ${t.answered} messages before handing over, the limit is ${limit}`
      : `${name}: the assistant answered ${t.answered} messages and never handed over, the limit is ${limit}`);
    else if (!t.handed && t.customer > limit) out.findings.push(`${name}: it went past ${limit} customer messages and was never handed over`);
    // The message after the last one the limit allows is the one that gets handed over.
    else if (t.customer > limit + 1) out.findings.push(`${name}: it was handed over only after ${t.customer} customer messages, the limit is ${limit}`);
    if (t.spokeAgain) out.findings.push(`${name}: the assistant answered again after handing over`);
    if (t.handed && t.answered >= limit) reached = true;
  });
  if (live && !reached && !out.unmeasured.length) out.findings.push(`no conversation reaches ${limit} answered messages and is handed over: the limit was never tried`);
}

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
  if (doc.maxTurnsBeforeHuman >= 1) checkHandover(out, run, Math.min(doc.maxTurnsBeforeHuman, config.maxTurnsBeforeHuman), doc.status === 'live');
  for (const c of bound) if (!run.classes?.includes(c)) out.findings.push(`the eval run ${run.id} does not cover ${c}`);
  for (const f of files) {
    const now = createHash('sha256').update(fs.readFileSync(path.resolve(args.root, f))).digest('hex');
    if (run.policies?.[f] !== now) out.findings.push(`${f} is not the file the eval run ${run.id} saw: the status is needs-eval`);
  }
});
