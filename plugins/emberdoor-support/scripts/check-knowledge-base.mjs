#!/usr/bin/env node
// Which help articles are past review, and which frequent ticket categories have no article?
//
//   node check-knowledge-base.mjs [--index knowledge-base.json] [--export <tickets.csv>] [--on YYYY-MM-DD]
//
// { "articles": [ { "file", "owner", "reviewBy", "categories": [] } ] }. The export has a "category"
// column. Price and policy references are checked by check-policy-refs.mjs.
import path from 'node:path';
import { parseCsv } from '../lib/csv.mjs';
import { inProject, json } from '../lib/inputs.mjs';
import { isDay, isText, program, readText, today } from '../lib/report.mjs';

const BOUNDARY = 'Boundary: an article listed for a category may still not answer it. Nothing is published or changed.';

program(import.meta.url, ['index', 'export', 'on'], BOUNDARY, (args, out) => {
  const doc = json(args, out, args.index ?? 'knowledge-base.json');
  const on = args.on ?? today();
  if (!isDay(on)) out.unmeasured.push(`--on must be a day of the calendar, YYYY-MM-DD, got ${on}`);
  if (!doc || !isDay(on)) return;
  if (!Array.isArray(doc.articles) || !doc.articles.length) { out.unmeasured.push('the index has no "articles"'); return; }
  const covered = new Set();
  for (const a of doc.articles) {
    if (!inProject(args.root, a.file)) out.findings.push(`${a.file}: the article does not exist`);
    if (!isText(a.owner)) out.findings.push(`${a.file}: no owner`);
    if (!isDay(a.reviewBy)) out.findings.push(`${a.file}: no review date`);
    else if (a.reviewBy < on) out.findings.push(`${a.file}: past its review date ${a.reviewBy}`);
    for (const c of a.categories ?? []) covered.add(c.toLowerCase());
  }
  if (!args.export) { out.unmeasured.push('coverage: no --export of tickets was given'); return; }
  const text = readText(path.resolve(args.root, args.export));
  const csv = text.error ? text : parseCsv(text.value);
  if (csv.error || !csv.header.includes('category') || !csv.rows.length) { out.unmeasured.push(`coverage: ${args.export} ${csv.error ?? 'needs a "category" column and at least one ticket'}`); return; }
  const gaps = [...Map.groupBy(csv.rows, (r) => r.category.toLowerCase())].filter(([c]) => !covered.has(c)).sort((a, b) => b[1].length - a[1].length);
  for (const [category, tickets] of gaps) out.findings.push(`category "${category || '(none)'}": ${tickets.length} ticket(s) and no article`);
});
