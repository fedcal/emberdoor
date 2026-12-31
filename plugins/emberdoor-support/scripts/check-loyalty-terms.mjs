#!/usr/bin/env node
// Does each rule of a loyalty programme implement a clause of the published terms, and did a changed
// rule reach accounting, legal and support?
//
//   node check-loyalty-terms.mjs [--terms loyalty-terms.json] [--root <project>]
//
// { "termsFile": "<published terms>", "rules": [ { "id", "kind": "earn" | "redeem" | "expiry" | "tier",
// "value", "clause" } ], "previous": [ the rules as last published ], "impact": "<change-impact.v1>" }
// A clause is text found in the terms file, such as "4.2".
import path from 'node:path';
import { json } from '../lib/inputs.mjs';
import { program, readJson, readText } from '../lib/report.mjs';
import { manifestProblems } from '../lib/contracts.mjs';

const BOUNDARY = 'Boundary: outstanding points are not valued, and whether the terms are lawful is not said.';
const DEPARTMENTS = ['accounting', 'legal', 'support'];
const same = (a, b) => JSON.stringify([a?.kind, a?.value, a?.clause]) === JSON.stringify([b?.kind, b?.value, b?.clause]);

program(import.meta.url, ['terms'], BOUNDARY, (args, out) => {
  const doc = json(args, out, args.terms ?? 'loyalty-terms.json');
  if (!doc) return;
  const published = readText(path.resolve(args.root, String(doc.termsFile)));
  if (published.error) { out.unmeasured.push(`the terms file ${doc.termsFile} ${published.error}`); return; }
  if (!Array.isArray(doc.rules) || !doc.rules.length || !Array.isArray(doc.previous)) { out.unmeasured.push('the file needs "rules" and "previous" (the rules as last published, or an empty list)'); return; }
  for (const r of doc.rules) {
    if (!r.clause) out.findings.push(`${r.id}: cites no clause of the terms`);
    else if (!new RegExp(`(^|[^\\w.])${String(r.clause).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w.]|\\.(?!\\d))`, 'm').test(published.value)) out.findings.push(`${r.id}: clause ${r.clause} is not in ${doc.termsFile}`);
  }
  const changed = doc.previous.length
    ? [...new Set([...doc.rules, ...doc.previous].map((r) => r.id))].filter((id) => !same(doc.rules.find((r) => r.id === id), doc.previous.find((r) => r.id === id)))
    : [];
  if (!changed.length) return;
  const manifest = typeof doc.impact === 'string' ? readJson(path.resolve(args.root, doc.impact)).value : null;
  const wrong = manifest ? manifestProblems(manifest) : ['it cannot be read'];
  if (wrong.length) { out.findings.push(`changed rule(s) ${changed.join(', ')} with no change-impact.v1 manifest (${wrong.join('; ')})`); return; }
  const reached = new Set(manifest.departments.map((d) => d.department));
  for (const d of DEPARTMENTS) if (!reached.has(d)) out.findings.push(`changed rule(s) ${changed.join(', ')}: the manifest touches nothing of ${d}`);
});
