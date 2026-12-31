#!/usr/bin/env node
// Emberdoor: recomputes the verdict of a usability or accessibility review from its findings, and compares.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node check-review.mjs <review.json>
//
// The rule is applied to what is written. A `high` finding counts as on the primary flow unless its id is in
// `metrics.secondaryPathFindings`: finding.v1 has no field for it, and silence must not make a review milder.
//
// Exit codes: 0 the verdict follows from the findings, 1 it does not or a finding is no finding, 2 not readable.

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { startedDirectly } from '../../../lib/entry.mjs';
import { flat } from '../../../lib/printable.mjs';

const ORDER = ['pass', 'pass-with-comments', 'block'];
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const atLeast = (a, b) => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);

/** `{ verdict, why }` as the table of the skill gives it. */
export function verdictOf({ findings, metrics = {}, dimension = '' }) {
  const secondary = new Set(metrics.secondaryPathFindings ?? []);
  const accessibility = /accessib|a11y|wcag/i.test(dimension);
  let out = { verdict: 'pass', why: 'only low or info findings, or none' };
  const raise = (verdict, why) => { if (atLeast(verdict, out.verdict) !== out.verdict) out = { verdict, why }; };
  if (/static/i.test(metrics.evidenceBase ?? '') && !accessibility) raise('pass-with-comments', 'the evidence is static only, and such a review may not return pass');
  for (const f of findings) {
    if (f.severity === 'critical') raise('block', `${f.id} is critical`);
    if (accessibility && /\(Level A\)/.test(f.standard ?? '') && f.severity !== 'info') raise('block', `${f.id} fails a Level A criterion`);
    if (accessibility && /\(Level AA\)/.test(f.standard ?? '') && f.severity !== 'info') raise('pass-with-comments', `${f.id} fails a Level AA criterion`);
    if (!accessibility && f.severity === 'high') raise(secondary.has(f.id) ? 'pass-with-comments' : 'block', `${f.id} is high ${secondary.has(f.id) ? 'on a secondary path' : 'on the primary flow'}`);
    if (['medium', 'high'].includes(f.severity)) raise('pass-with-comments', `${f.id} is ${f.severity}`);
  }
  return out;
}

export function problemsOf(review) {
  const out = [];
  if (review?.schema !== 'review.v1' || !Array.isArray(review.findings)) throw new Error('this is not a review.v1 with a list of findings');
  const ids = new Set();
  for (const [i, f] of review.findings.entries()) {
    const name = f?.id ?? `finding ${i + 1}`;
    if (!f?.id || ids.has(f.id)) out.push(`${name}: ${f?.id ? 'the id is used twice' : 'it has no id'}`);
    ids.add(f?.id);
    if (!SEVERITIES.includes(f?.severity)) out.push(`${name}: "${f?.severity}" is no severity`);
    if (String(f?.failureScenario ?? '').trim().length < 40) out.push(`${name}: the failure scenario does not say who does what and what goes wrong`);
    if (/accessib|a11y|wcag/i.test(review.dimension ?? '') && !String(f?.standard ?? '').trim()) out.push(`${name}: it names no criterion`);
    // SC 1.4.10 and 2.5.8 are measured by a tool, or somebody says that they were not.
    if (/\b(1\.4\.10|2\.5\.8)\b/.test(f?.standard ?? '') && !(f.evidence ?? []).some((e) => /report\.json|by hand/i.test(`${e?.ref} ${e?.detail ?? ''}`))) out.push(`${name}: reflow and target size cite the report.json of check-page.mjs, or say "by hand" and why`);
  }
  for (const id of review.metrics?.secondaryPathFindings ?? []) if (!ids.has(id)) out.push(`metrics.secondaryPathFindings names ${id}, which is no finding of this review`);
  const { verdict, why } = verdictOf(review);
  if (review.verdict !== verdict) out.push(`the verdict is "${review.verdict}", the findings give "${verdict}": ${why}`);
  return out;
}

export function main(args) {
  try {
    if (args.length !== 1) throw new Error('usage: check-review.mjs <review.json>');
    const review = JSON.parse(readFileSync(args[0], 'utf8'));
    const problems = problemsOf(review);
    problems.forEach((p) => console.error(flat(`FAIL  ${p}`)));
    if (!problems.length) console.log(flat(`ok  ${review.findings.length} finding(s), verdict "${review.verdict}": ${verdictOf(review).why}`));
    return problems.length ? 1 : 0;
  } catch (e) {
    console.error(flat(`could not check: ${e.message}`));
    return 2;
  }
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
