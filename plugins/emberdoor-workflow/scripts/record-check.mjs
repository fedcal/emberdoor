#!/usr/bin/env node
/**
 * Checks what the schema language cannot say about design.v1, plan.v2 and debug.v1. It assumes the
 * record already passed its schema (blackboard_write does that).
 *
 *   node record-check.mjs <record.json>
 *   node record-check.mjs --hash <design.json>
 *   node record-check.mjs --approved [--branch <name>] <design.json>
 *
 * Contract:
 *   1. A design that is not a draft has exactly one chosen approach, and marks every observed
 *      behaviour keep, change or drop.
 *   2. --hash prints "sha256:<hex>" of the design without its top-level approval and producedBy,
 *      as JSON with no white space, object keys sorted by UTF-16 code unit at every level, arrays
 *      in their order, strings and numbers as JSON.stringify writes them, encoded as UTF-8. In every
 *      string, CRLF and CR become LF and the text is put in Unicode NFC first.
 *   3. --approved passes only when the approval holds that hash, the design is not a draft and,
 *      when both name a branch, the branch is the same.
 *   4. A run or verify step of a plan has a command and what is expected.
 *   5. A debugging record marked fixed names the root cause and a check that failed before the fix.
 * Exit 0 it holds, 1 it does not, 2 could not tell (never treat 2 as a pass). Node standard
 * library only.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

import { visibleLine } from '../lib/printable.mjs';

const unknown = (message) => {
  process.stderr.write(`record-check: could not tell: ${visibleLine(message)}\n`);
  process.exit(2);
};
const filled = (v) => typeof v === 'string' && v.trim() !== '';
const list = (v, name) => (Array.isArray(v) ? v : unknown(`${name} is not a list`));

// The same text typed on another system must hash the same.
const normal = (text) => text.replace(/\r\n?/g, '\n').normalize('NFC');

function canonical(value) {
  if (typeof value === 'string') return JSON.stringify(normal(value));
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

function hashOf(design) {
  const { approval, producedBy, ...content } = design;
  return `sha256:${crypto.createHash('sha256').update(canonical(content), 'utf8').digest('hex')}`;
}

function designProblems(doc) {
  if (doc.draft === true) return [];
  const chosen = list(doc.approaches, 'approaches').filter((a) => a?.chosen === true).length;
  const unmarked = list(doc.observedBehaviour ?? [], 'observedBehaviour').filter((o) => !['keep', 'change', 'drop'].includes(o?.mark));
  return [
    ...(chosen === 1 ? [] : [`exactly one approach is chosen, not ${chosen}; say draft if the choice is still open`]),
    ...unmarked.map((o) => `mark "${o?.behaviour}" keep, change or drop, or say draft`),
  ];
}

function approvalProblems(doc, branch) {
  const { approval } = doc;
  if (!approval) return ['no approval'];
  if (doc.draft === true) return ['a draft cannot be approved'];
  if (approval.contentHash !== hashOf(doc)) return ['the design changed after it was approved: it is not approved'];
  if (branch !== null && approval.branch && approval.branch !== branch) return [`the approval is for branch ${approval.branch}, not ${branch}`];
  return [];
}

const planProblems = (doc) => list(doc.tasks, 'tasks').flatMap((task) => list(task?.steps, 'steps')
  .filter((s) => ['run', 'verify'].includes(s?.kind))
  .flatMap((s) => ['command', 'expected'].filter((k) => !filled(s[k])).map((k) => `task ${task.id}: a ${s.kind} step has no ${k}`)));

function debugProblems(doc) {
  if (doc.status !== 'fixed' || (filled(doc.rootCause) && filled(doc.regressionTest?.name) && doc.regressionTest.failedBeforeFix === true)) return [];
  return ['fixed needs rootCause and a regressionTest that failed before the fix; otherwise say mitigated or not-reproduced'];
}

const CHECKS = { 'design.v1': designProblems, 'plan.v2': planProblems, 'debug.v1': debugProblems };

const args = process.argv.slice(2);
let mode = null;
let branch = null;
let file = null;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--hash' || args[i] === '--approved') mode = args[i];
  else if (args[i] === '--branch' && args[i + 1]) branch = args[(i += 1)];
  else if (!args[i].startsWith('-') && file === null) file = args[i];
  else unknown(`unexpected argument "${args[i]}"`);
}
if (file === null) unknown('usage: record-check.mjs [--hash | --approved [--branch <name>]] <record.json>');

let doc;
try {
  doc = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch {
  unknown(`${file} is missing or not JSON`);
}
if (!Object.hasOwn(CHECKS, doc?.schema)) unknown(`${file} is not a design.v1, plan.v2 or debug.v1`);
if (mode && doc.schema !== 'design.v1') unknown(`${mode} applies to design.v1`);

if (mode === '--hash') {
  process.stdout.write(`${hashOf(doc)}\n`);
} else {
  const problems = [...CHECKS[doc.schema](doc), ...(mode === '--approved' ? approvalProblems(doc, branch) : [])];
  process.stdout.write(`${[...problems, problems.length ? 'DOES NOT HOLD' : 'holds'].map((l) => visibleLine(l)).join('\n')}\n`);
  process.exit(problems.length ? 1 : 0);
}
