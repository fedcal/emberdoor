#!/usr/bin/env node
// Does every answer of a questionnaire or tender rest on evidence that exists and is recent enough?
//
//   node answers-lint.mjs --answers <answers.csv> [--on YYYY-MM-DD] [--root <project>]
//
// Columns: id, kind (mandatory, weighted, informational), question, answer, evidence (a file in the
// project), evidenceDate. An empty answer or "not evidenced" is listed for a person. Config
// sales.answers.maxEvidenceAgeDays. It sends nothing.
import fs from 'node:fs';
import path from 'node:path';
import { csv, isDay, program } from '../lib/inputs.mjs';

const BOUNDARY = 'Boundary: this checks that a cited file exists and how old the evidence is, not that it supports the answer. A person reads that, and a person sends.';
const KINDS = ['mandatory', 'weighted', 'informational'];
const NONE = /^(not evidenced|)$/i;

program(import.meta.url, ['answers', 'on'], BOUNDARY, (args, out, config) => {
  const rows = csv(args, out, 'answers', ['id', 'kind', 'question', 'answer', 'evidence', 'evidenceDate']);
  const max = config.answers?.maxEvidenceAgeDays;
  if (!(max >= 0)) out.unmeasured.push('set sales.answers.maxEvidenceAgeDays in config.json');
  const on = args.on ?? new Date().toISOString().slice(0, 10);
  if (!isDay(on)) out.unmeasured.push('--on must be YYYY-MM-DD');
  if (!rows || out.unmeasured.length) return;
  for (const r of rows) {
    if (!KINDS.includes(r.kind)) out.unmeasured.push(`${r.id}: kind is one of ${KINDS.join(', ')}`);
    if (NONE.test(r.answer)) { out.lines.push(`for a person: ${r.id} (${r.kind}) is not evidenced`); continue; }
    const target = r.evidence && path.resolve(args.root, r.evidence);
    if (!r.evidence) out.findings.push(`${r.id}: answered with no evidence`);
    else if (path.relative(args.root, target).startsWith('..') || !fs.existsSync(target) || !fs.statSync(target).isFile()) out.findings.push(`${r.id}: ${r.evidence} is not a file of the project`);
    else if (target === path.resolve(args.root, args.answers)) out.findings.push(`${r.id}: the evidence is the questionnaire itself`);
    else if (!isDay(r.evidenceDate) || r.evidenceDate > on) out.findings.push(`${r.id}: the evidence has no date up to ${on}`);
    else if ((Date.parse(on) - Date.parse(r.evidenceDate)) / 86_400_000 > max) out.findings.push(`${r.id}: review, the evidence is older than ${max} days`);
  }
  out.checked = rows.length;
});
