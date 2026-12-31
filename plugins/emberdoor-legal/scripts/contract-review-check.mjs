#!/usr/bin/env node
/**
 * contract-review-check — does each finding of a contract review point at a clause and at a playbook topic?
 *
 *   node contract-review-check.mjs <review.json> --document <file> --playbook <contract-playbook.json> [--json]
 *
 * For every finding of a review.v1 it asks three things: `location.file` is the document and `location.line` is one
 * of its lines; an `evidence[].excerpt` is really written there, from that line on; `category` is a topic of the playbook.
 * It never says whether a finding is right, or what a clause means.
 *
 * EXIT CODES: 0 every finding is tied · 1 one is not · 2 could not measure (a file is missing, empty or not in
 * the expected form, the playbook has no topic, or the review has no finding). Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { startedDirectly } from '../lib/entry.mjs';
import { printJson, visibleLine } from '../lib/printable.mjs';

const USAGE = 'usage: contract-review-check.mjs <review.json> --document <file> --playbook <contract-playbook.json> [--json]';
const EXCERPT_MIN = 12;
const squash = (s) => String(s).normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

export function reviewProblems(review, { topics, document, name }) {
  const known = new Set(topics.map(squash));
  const lines = document.split(/\r\n|\r|\n/);
  return review.findings.flatMap((f, i) => {
    const id = typeof f?.id === 'string' && f.id ? f.id : `number ${i + 1}`;
    const out = [];
    const say = (rule, message) => out.push({ id, rule, message });
    if (!known.has(squash(f?.category ?? ''))) say('no-playbook-topic', `category ${JSON.stringify(f?.category ?? null)} is not a topic of the playbook`);
    const line = f?.location?.line;
    if (!f?.location?.file || path.basename(f.location.file) !== path.basename(name)) say('no-clause-location', `location.file must be ${path.basename(name)}`);
    else if (!Number.isInteger(line) || line < 1 || line > lines.length) say('no-clause-location', `location.line must be a line of the document, from 1 to ${lines.length}`);
    else {
      const from = squash(lines.slice(line - 1).join(' '));
      const quotes = (f.evidence ?? []).map((e) => squash(e?.excerpt ?? '')).filter((q) => q.length >= EXCERPT_MIN);
      const opening = squash(lines[line - 1]);
      if (!quotes.length) say('no-quotation', `evidence needs an excerpt of the clause, at least ${EXCERPT_MIN} characters`);
      else if (!quotes.some((q) => from.includes(q) && from.indexOf(q) <= opening.length)) say('quotation-not-found', `no excerpt starts on line ${line} of the document`);
    }
    return out;
  });
}

function read(file, what) {
  let text;
  try { text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { throw new Error(`${what} cannot be read (${e.code ?? 'error'})`); }
  if (!text.trim()) throw new Error(`${what} is empty`);
  return text;
}
const json = (file, what) => { const text = read(file, what); try { return JSON.parse(text); } catch { throw new Error(`${what} is not valid JSON`); } };

function main(argv) {
  const o = {};
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') o.json = true;
    else if (['--document', '--playbook'].includes(argv[i]) && argv[i + 1]) { o[argv[i].slice(2)] = argv[i + 1]; i += 1; } else rest.push(argv[i]);
  }
  if (rest.length !== 1 || rest[0].startsWith('--') || !o.document || !o.playbook) { console.error(USAGE); return 2; }
  let found;
  let total;
  try {
    const playbook = json(o.playbook, 'the playbook');
    const topics = (Array.isArray(playbook?.rows) ? playbook.rows : []).map((r) => r?.topic).filter((t) => typeof t === 'string' && t.trim());
    if (playbook?.register !== 'contract-playbook' || !topics.length) throw new Error('the playbook has no topic');
    const review = json(rest[0], 'the review');
    if (review?.schema !== 'review.v1' || !Array.isArray(review.findings)) throw new Error('the review is not a review.v1');
    if (!review.findings.length) throw new Error('the review has no finding, so nothing was tied to a clause: name each topic that was looked for in the reply');
    total = review.findings.length;
    found = reviewProblems(review, { topics, document: read(o.document, 'the document'), name: o.document });
  } catch (e) { console.error(visibleLine(`could not measure: ${e.message}`)); return 2; }
  if (o.json) console.log(printJson({ findings: found, checked: total }));
  else {
    for (const f of found) console.log(visibleLine(`${f.id}  ${f.rule}: ${f.message}`));
    console.log(`${total} review finding${total === 1 ? '' : 's'} looked at, ${found.length} problem${found.length === 1 ? '' : 's'}. This does not say whether a finding is right.`);
  }
  return found.length ? 1 : 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
