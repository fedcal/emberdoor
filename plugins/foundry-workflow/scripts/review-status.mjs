#!/usr/bin/env node
/**
 * Says whether every finding of a branch's review.v2 files is closed.
 *
 *   node review-status.mjs [--head <sha>] <review.json>...     (oldest first)
 *
 * Contract:
 *   1. A finding with no disposition is open.
 *   2. A disposition counts only with its evidence: fixed needs testName, rejected evidence,
 *      parked ruling and decidedBy, deferred reason.
 *   3. A critical or high finding stays open when deferred, or parked by anyone but a human.
 *   4. With --head, one file must have reviewed that commit.
 *   5. A review of that commit saying not-ready with no finding anywhere blocks.
 *   6. When several files dispose of one finding, the last one wins.
 * Exit 0 closed, 1 something is open, 2 could not tell (never treat 2 as a pass). It reads what
 * the files say; it does not run the tests they name. Node standard library only.
 */
import fs from 'node:fs';

const NEEDS = { fixed: ['testName'], rejected: ['evidence'], parked: ['ruling', 'decidedBy'], deferred: ['reason'] };
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const BLOCKING = new Set(['critical', 'high']);
const SHA = /^[0-9a-f]{7,64}$/;
const filled = (v) => typeof v === 'string' && v.trim() !== '';

const unknown = (message) => {
  process.stderr.write(`review-status: could not tell: ${message}\n`);
  process.exit(2);
};

function load(file) {
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return unknown(`${file} is missing or not JSON`);
  }
  if (doc?.schema !== 'review.v2' || !Array.isArray(doc.findings) || !SHA.test(doc.head)) unknown(`${file} is not a review.v2`);
  if (doc.findings.some((f) => !filled(f?.id) || !SEVERITIES.includes(f.severity))) unknown(`${file} has a finding without an id or a known severity`);
  return doc;
}

function collect(docs) {
  const findings = new Map();
  for (const f of docs.flatMap((d) => d.findings)) {
    const seen = findings.get(f.id);
    if (seen && (seen.title !== f.title || seen.severity !== f.severity)) unknown(`two different findings share the id ${f.id}`);
    findings.set(f.id, f);
  }
  const closed = new Map();
  for (const doc of docs) {
    for (const [status, entries] of Object.entries(doc.dispositions ?? {})) {
      if (!NEEDS[status] || !Array.isArray(entries)) unknown(`unknown disposition "${status}"`);
      for (const entry of entries) {
        if (!findings.has(entry?.findingId)) unknown(`a disposition names no known finding: ${entry?.findingId}`);
        closed.set(entry.findingId, { ...entry, status });
      }
    }
  }
  return { findings, closed };
}

function whyOpen(finding, disposition) {
  if (!disposition) return 'no disposition';
  const missing = NEEDS[disposition.status].filter((k) => !filled(disposition[k]));
  if (missing.length) return `${disposition.status} without ${missing.join(' and ')}`;
  if (!BLOCKING.has(finding.severity)) return null;
  if (disposition.status === 'deferred') return `a ${finding.severity} finding cannot be deferred`;
  if (disposition.status === 'parked' && disposition.decidedBy !== 'human') return `a ${finding.severity} finding needs a human to park it`;
  return null;
}

const args = process.argv.slice(2);
const at = args.indexOf('--head');
const head = at >= 0 ? args[at + 1] : null;
const files = at >= 0 ? [...args.slice(0, at), ...args.slice(at + 2)] : args;
if (!files.length || (at >= 0 && !SHA.test(head ?? ''))) unknown('usage: review-status.mjs [--head <sha>] <review.json>...');

const docs = files.map(load);
const { findings, closed } = collect(docs);
const problems = [...findings.values()]
  .map((f) => ({ f, why: whyOpen(f, closed.get(f.id)) }))
  .filter((r) => r.why)
  .map((r) => `open ${r.f.id} [${r.f.severity}] ${r.f.title ?? ''}: ${r.why}`);

if (head) {
  const ofHead = docs.filter((d) => head.startsWith(d.head) || d.head.startsWith(head));
  if (!ofHead.length) problems.push(`commit ${head.slice(0, 7)} has not been reviewed`);
  else if (!findings.size && ofHead.some((d) => d.mergeVerdict === 'not-ready')) problems.push('the review says not-ready and lists no finding');
}

const lines = [
  ...problems,
  ...[...closed].filter(([, d]) => d.status !== 'fixed').map(([id, d]) => `${d.status} ${id}: ${d.ruling ?? d.evidence ?? d.reason ?? ''}`),
  ...docs.flatMap((d) => d.declinedToJudge ?? []).map((t) => `not judged: ${t}`),
  `${findings.size} finding(s), ${problems.length ? `NOT CLOSED (${problems.length})` : 'closed'}`,
];
process.stdout.write(`${lines.join('\n')}\n`);
process.exit(problems.length ? 1 : 0);
