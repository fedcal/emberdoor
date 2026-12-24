#!/usr/bin/env node
/**
 * Says whether every finding of a branch's review.v2 files is closed.
 *
 *   node review-status.mjs [--head <sha> [--base <ref>]] <review.json>...
 *
 * Give each review before the dispositions that answer it.
 *
 * Contract:
 *   1. A finding with no disposition is open.
 *   2. A disposition counts only with its evidence: fixed needs testName, rejected evidence,
 *      parked ruling and decidedBy, deferred reason.
 *   3. A critical or high finding stays open when deferred, or parked by anyone but a human.
 *   4. With --head, one file must have reviewed that commit. With --base too, every commit of
 *      base..head that is not a merge must lie in the range of some review (asked of git).
 *   5. A review of --head is judged on its own: not-ready blocks unless that same file lists a
 *      critical or high finding, which rules 1 to 3 then judge. Other rounds do not answer for it.
 *      A not-ready review without one also covers no commit under rule 4. A file carrying
 *      dispositions is a copy: it gives the verdict only when the review itself is not given.
 *   6. When several files dispose of one finding, the last one wins; a later file listing the
 *      finding again without a disposition reopens it.
 * Exit 0 closed, 1 something is open, 2 could not tell (never treat 2 as a pass). It reads what
 * the files say; it does not run the tests they name. Node standard library only.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const NEEDS = { fixed: ['testName'], rejected: ['evidence'], parked: ['ruling', 'decidedBy'], deferred: ['reason'] };
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const BLOCKING = new Set(['critical', 'high']);
const VERDICTS = new Set(['ready', 'ready-with-fixes', 'not-ready']);
const SHA = /^[0-9a-f]{7,64}$/;
const isSha = (v) => typeof v === 'string' && SHA.test(v);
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
  if (doc?.schema !== 'review.v2' || !Array.isArray(doc.findings) || !isSha(doc.head)) unknown(`${file} is not a review.v2`);
  if (!VERDICTS.has(doc.mergeVerdict)) unknown(`${file} has no readable mergeVerdict`);
  if (doc.declinedToJudge !== undefined && !Array.isArray(doc.declinedToJudge)) unknown(`${file}: declinedToJudge is not a list`);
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
    for (const f of doc.findings) closed.delete(f.id);
    for (const [status, entries] of Object.entries(doc.dispositions ?? {})) {
      if (!Object.hasOwn(NEEDS, status) || !Array.isArray(entries)) unknown(`unknown disposition "${status}"`);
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

/** not-ready with nothing serious to fix: something could not be judged. */
const inconclusive = (d) => d.mergeVerdict === 'not-ready' && !d.findings.some((f) => BLOCKING.has(f.severity));

const git = (...args) => execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const commits = (...range) => git('rev-list', ...range).split('\n').filter(Boolean);

/** Commits of base..head that no review's range holds. */
function unreviewed(base, head, docs) {
  let wanted;
  try {
    wanted = commits('--no-merges', '--end-of-options', `${base}..${head}`);
  } catch {
    return unknown(`git cannot list ${base}..${head.slice(0, 7)}`);
  }
  const seen = new Set(docs.flatMap((d) => {
    if (!isSha(d.base) || inconclusive(d)) return [];
    try {
      return commits(`${d.base}..${d.head}`);
    } catch {
      return []; // a range that no longer exists covers nothing
    }
  }));
  return wanted.filter((c) => !seen.has(c));
}

const files = process.argv.slice(2);
const option = (name) => {
  const i = files.indexOf(name);
  return i < 0 ? null : (files.splice(i, 2)[1] ?? '');
};
const head = option('--head');
const base = option('--base');
if (!files.length || (head !== null && !SHA.test(head)) || (base !== null && (head === null || !base || base.startsWith('-')))) {
  unknown('usage: review-status.mjs [--head <sha> [--base <ref>]] <review.json>...');
}

const docs = files.map(load);
const { findings, closed } = collect(docs);
const problems = [...findings.values()]
  .map((f) => ({ f, why: whyOpen(f, closed.get(f.id)) }))
  .filter((r) => r.why)
  .map((r) => `open ${r.f.id} [${r.f.severity}] ${r.f.title ?? ''}: ${r.why}`);

if (head !== null) {
  const ofHead = docs.filter((d) => head.startsWith(d.head) || d.head.startsWith(head));
  if (!ofHead.length) problems.push(`commit ${head.slice(0, 7)} has not been reviewed`);
  else if (ofHead.filter((d, _, all) => !d.dispositions || all.every((o) => o.dispositions)).some(inconclusive)) {
    problems.push(`the review of ${head.slice(0, 7)} says not-ready and lists no critical or high finding: see what it could not check`);
  }
}
if (base !== null) {
  const missed = unreviewed(base, head, docs);
  if (missed.length) problems.push(`${missed.length} commit(s) in no reviewed range, for example ${missed[0].slice(0, 7)}`);
}

const lines = [
  ...problems,
  ...[...closed].filter(([, d]) => d.status !== 'fixed').map(([id, d]) => `${d.status} ${id}: ${d.ruling ?? d.evidence ?? d.reason ?? ''}`),
  ...docs.flatMap((d) => d.declinedToJudge ?? []).map((t) => `not judged: ${t}`),
  `${findings.size} finding(s), ${problems.length ? `NOT CLOSED (${problems.length})` : 'closed'}`,
];
process.stdout.write(`${lines.join('\n')}\n`);
process.exit(problems.length ? 1 : 0);
