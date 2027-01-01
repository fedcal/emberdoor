#!/usr/bin/env node
/**
 * Says whether a branch's review rounds leave anything open.
 *
 *   node review-status.mjs [--head <sha> [--base <ref>]] <review.json>...
 *
 * A round is one directory, named <branch>-<head7>[-r<N>]: a review and, beside it, the copy that
 * records dispositions. A later round is one on a commit that contains this one, or the same commit
 * with a higher N. Who judged is the author.kind inside the files, never their names. The order of
 * the arguments does not matter.
 *
 * Contract:
 *   1. No finding is dropped: the findings of all files count, and one with no disposition is open.
 *   2. A disposition counts only with its evidence: fixed needs testName, rejected evidence,
 *      parked ruling and decidedBy, deferred reason.
 *   3. A critical or high finding stays open when deferred, or parked by anyone but a human.
 *   4. A reviewer round reviews commits. A self round does only beside a person round on the same
 *      commit that did not say not-ready. A person round adds findings, and reviews and clears
 *      nothing by itself. With --head, a round that reviews must have reviewed that commit. With
 *      --base too, every commit of base..head, merges included, must lie in the range of such a
 *      round. One exception: a merge of a commit already in --base whose tree equals the automatic
 *      merge of its parents needs no review. A conflict, a hand edit, or a merge of anything else does.
 *   5. A disposition counts from the round of its finding or a later one. A later round that
 *      reports the finding again reopens it. Several that count must all close it.
 *   6. Each declinedToJudge item blocks, whatever happens to the findings, until a disposition of
 *      its id closes it under rules 2 and 5: held (judged, with evidence) or fixed; rejected or
 *      parked only with decidedBy human; never deferred. Or a later round that
 *      reviews, whose range holds all of its range, lists nothing. A not-ready with no finding and
 *      nothing listed is cleared only the second way. When the commit is no longer in --head, a
 *      clean round of --head over all of base..head clears.
 *   7. A review left in a round directory next to a given one and not given is not a pass, when it
 *      carries the same branch name or, with --base, is of a commit of base..head.
 * Exit 0 closed, 1 something is open, 2 could not tell (never treat 2 as a pass): an unreadable
 * file, two commits or two kinds of author in one directory, an empty base..head, a git that cannot recompute a merge
 * (needs 2.38), a merge to recompute where the repository's own settings name a merge program, which
 * is not started. It reads what the files say; it does not run the tests they name. Recomputing a
 * merge writes tree objects.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { MERGE_PROGRAMS, namedByProject, runGit } from '../lib/safe-git.mjs';
import { visibleLine } from '../lib/printable.mjs';

const NEEDS = { fixed: ['testName'], held: ['evidence'], rejected: ['evidence'], parked: ['ruling', 'decidedBy'], deferred: ['reason'] };
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const BLOCKING = new Set(['critical', 'high']);
const KINDS = new Set(['reviewer', 'person', 'self']);
const VERDICTS = new Set(['ready', 'ready-with-fixes', 'not-ready']);
const SHA = /^[0-9a-f]{7,64}$/;
const isSha = (v) => typeof v === 'string' && SHA.test(v);
const filled = (v) => typeof v === 'string' && v.trim() !== '';

const unknown = (message) => {
  process.stderr.write(`review-status: could not tell: ${visibleLine(message)}\n`);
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
  if (!KINDS.has(doc.author?.kind)) unknown(`${file} names no kind of author`);
  const declined = doc.declinedToJudge ?? [];
  if (!Array.isArray(declined) || declined.some((d) => !filled(d?.id) || !filled(d.what))) unknown(`${file}: declinedToJudge is not a list of id and what`);
  if (doc.findings.some((f) => !filled(f?.id) || !SEVERITIES.includes(f.severity))) unknown(`${file} has a finding without an id or a known severity`);
  return doc;
}

function whyOpen(finding, disposition) {
  if (!disposition) return 'no disposition';
  if (disposition.status === 'held' && !finding.unjudged) return 'held answers an unjudged item, not a finding';
  const missing = NEEDS[disposition.status].filter((k) => !filled(disposition[k]));
  if (missing.length) return `${disposition.status} without ${missing.join(' and ')}`;
  if (!BLOCKING.has(finding.severity)) return null;
  if (finding.unjudged && disposition.status === 'rejected' && disposition.decidedBy !== 'human') return 'nobody judged it: rejecting it needs a human';
  if (disposition.status === 'deferred') return `a ${finding.severity} finding cannot be deferred`;
  if (disposition.status === 'parked' && disposition.decidedBy !== 'human') return `a ${finding.severity} finding needs a human to park it`;
  return null;
}

const git = (...args) => runGit(process.cwd(), args, { maxBuffer: 64 * 1024 * 1024, timeoutMs: 60_000 });
const attempt = (...args) => {
  try {
    return git(...args).split('\n').filter(Boolean);
  } catch {
    return null;
  }
};
const sameCommit = (a, b) => a.startsWith(b) || b.startsWith(a);
const contains = (commit, ancestor) => sameCommit(commit, ancestor) || attempt('merge-base', '--is-ancestor', ancestor, commit) !== null;

/** One round per directory. A range git cannot read, or an empty one, is null. */
function roundsOf(files) {
  const byDir = new Map();
  for (const file of files) {
    const dir = path.dirname(path.resolve(file));
    byDir.set(dir, [...(byDir.get(dir) ?? []), load(file)]);
  }
  return [...byDir].map(([dir, docs]) => {
    const name = path.basename(dir);
    if (docs.some((d) => !sameCommit(d.head, docs[0].head))) unknown(`${name} holds reviews of two commits: one was overwritten or misplaced`);
    if (docs.some((d) => d.author.kind !== docs[0].author.kind)) unknown(`${name} holds two kinds of author: one round, one author`);
    const ranges = docs.map((d) => (isSha(d.base) ? attempt('rev-list', `${d.base}..${d.head}`) : null));
    // One id is one item: two under it would let one disposition close both.
    const items = new Map();
    for (const listed of docs.map((d) => d.declinedToJudge ?? [])) {
      for (const item of listed) {
        const twice = listed.filter((o) => o.id === item.id).length > 1;
        if (twice || (items.get(item.id)?.what ?? item.what) !== item.what) unknown(`two different entries share the id ${item.id}`);
        items.set(item.id, item);
      }
    }
    const declined = [...items.values()];
    const bare = !declined.length && docs.some((d) => d.mergeVerdict === 'not-ready') && !docs.some((d) => d.findings.length);
    return {
      name,
      docs,
      kind: docs[0].author.kind,
      asksChanges: docs.some((d) => d.mergeVerdict === 'not-ready'),
      head: docs[0].head,
      n: Number(/-r(\d+)$/.exec(name)?.[1] ?? 1),
      range: ranges.includes(null) || !ranges.flat().length ? null : new Set(ranges.flat()),
      declined,
      bare,
      clean: !declined.length && !bare,
    };
  });
}

/** The rounds that count as a review of their commits. */
const reviewing = (rounds) => rounds.filter((r) => r.kind === 'reviewer'
  || (r.kind === 'self' && rounds.some((p) => p.kind === 'person' && !p.asksChanges && sameCommit(p.head, r.head))));

const isLater = (a, b) => (sameCommit(a.head, b.head) ? a.n > b.n : contains(a.head, b.head));

function findingsOf(rounds) {
  const findings = new Map();
  for (const round of rounds) {
    for (const f of round.docs.flatMap((d) => d.findings)) {
      const seen = findings.get(f.id);
      if (seen && (seen.finding.title !== f.title || seen.finding.severity !== f.severity)) unknown(`two different findings share the id ${f.id}`);
      findings.set(f.id, { finding: f, listedIn: new Set([...(seen?.listedIn ?? []), round]) });
    }
  }
  return findings;
}

/** Unjudged items, weighed like high findings: only their own dispositions or a clean round close them. */
function unjudgedOf(rounds, findings) {
  const items = new Map();
  for (const round of rounds) {
    for (const { id, what } of round.declined) {
      const seen = items.get(id);
      if (findings.has(id) || (seen && seen.finding.title !== what)) unknown(`two different entries share the id ${id}`);
      items.set(id, { finding: { id, severity: 'high', title: what, unjudged: true }, listedIn: new Set([...(seen?.listedIn ?? []), round]) });
    }
  }
  return items;
}

function dispositionsOf(rounds, known) {
  const all = [];
  for (const round of rounds) {
    for (const [status, entries] of round.docs.flatMap((d) => Object.entries(d.dispositions ?? {}))) {
      if (!Object.hasOwn(NEEDS, status) || !Array.isArray(entries)) unknown(`unknown disposition "${status}"`);
      for (const entry of entries) {
        if (!known.has(entry?.findingId)) unknown(`a disposition names no known finding: ${entry?.findingId}`);
        all.push({ ...entry, status, round });
      }
    }
  }
  return all;
}

/** Of the dispositions made late enough to count, those no later one supersedes. */
function standing(id, { listedIn }, dispositions) {
  const counted = dispositions.filter((d) => d.findingId === id && [...listedIn].every((r) => r === d.round || isLater(d.round, r)));
  return counted.filter((d) => !counted.some((o) => isLater(o.round, d.round)));
}

/** True when `commit` merges something already in `base` and nothing was done by hand. */
function isUntouchedBaseMerge(commit, base) {
  const [, first, other, ...more] = attempt('rev-list', '--parents', '-n', '1', commit)?.[0].split(' ') ?? [];
  if (!other || more.length || !contains(base, other)) return false;
  if (namedByProject(process.cwd(), MERGE_PROGRAMS)) unknown(`the merge ${commit.slice(0, 7)} is not recomputed: the git settings of this project name a merge program, which is not started`);
  let merged;
  try {
    merged = git('merge-tree', '--write-tree', first, other);
  } catch (e) {
    if (e.status === 1) return false; // a conflict: somebody resolved it
    return unknown(`git cannot recompute the merge ${commit.slice(0, 7)} (needs git 2.38 or later)`);
  }
  return merged.split('\n')[0] === attempt('rev-parse', `${commit}^{tree}`)?.[0];
}

/** --head less the untouched merges of the base on top of it that no round reviewed. */
function reviewedHead(head, base, reviews) {
  let at = attempt('rev-parse', '--verify', '--quiet', '--end-of-options', `${head}^{commit}`)?.[0];
  if (!at) unknown(`git cannot read ${head.slice(0, 7)}`);
  while (!reviews.some((r) => sameCommit(r.head, at)) && isUntouchedBaseMerge(at, base)) at = git('rev-parse', `${at}^1`).trim();
  return at;
}

function commitsBetween(base, head) {
  const wanted = attempt('rev-list', '--end-of-options', `${base}..${head}`);
  if (!wanted) unknown(`git cannot list ${base}..${head.slice(0, 7)}`);
  if (!wanted.length) unknown(`no commit between ${base.slice(0, 7)} and ${head.slice(0, 7)}: pass the commit the work started from`);
  return wanted;
}

function isCleared(gap, reviews, head, wanted) {
  const holds = (round, commits) => round.range !== null && commits.every((c) => round.range.has(c));
  const rewritten = wanted !== null && !contains(head, gap.head);
  return reviews.some((clean) => clean.clean && (
    (isLater(clean, gap) && gap.range !== null && holds(clean, [...gap.range]))
    || (rewritten && sameCommit(clean.head, head) && holds(clean, wanted))));
}

const headOf = (file) => {
  try {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    return doc?.schema === 'review.v2' && isSha(doc.head) ? doc.head : null;
  } catch {
    return null;
  }
};

/** A review left in another round directory and not passed would be evidence lost. */
function assertNoneLeftOut(files, wanted) {
  const given = new Set(files.map((f) => path.resolve(f)));
  for (const dir of new Set([...given].map((f) => path.dirname(f)))) {
    const branch = /^(.*)-[0-9a-f]{7}(?:-r\d+)?$/.exec(path.basename(dir))?.[1];
    if (branch === undefined) continue;
    const sibling = new RegExp(`^${branch.replaceAll('.', '\\.')}-[0-9a-f]{7}(?:-r\\d+)?$`);
    const onBranch = (file) => wanted?.some((c) => c.startsWith(headOf(file) ?? '-'));
    for (const name of fs.readdirSync(path.dirname(dir))) {
      const folder = path.join(path.dirname(dir), name);
      if (!fs.statSync(folder).isDirectory()) continue;
      for (const file of fs.readdirSync(folder).filter((f) => f.endsWith('.json'))) {
        const other = path.join(folder, file);
        if (!given.has(other) && headOf(other) && (sibling.test(name) || onBranch(other))) unknown(`${name}/${file} was not given`);
      }
    }
  }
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

const rounds = roundsOf(files);
const reviews = reviewing(rounds);
const findings = findingsOf(rounds);
const unjudged = unjudgedOf(rounds, findings);
const dispositions = dispositionsOf(rounds, new Map([...findings, ...unjudged]));
const closed = new Map();
const problems = [];

/** Why an entry is still open after the dispositions that stand, or null. */
function openBecause(id, entry) {
  const last = standing(id, entry, dispositions);
  if (last.length) closed.set(id, last[0]);
  return last.length ? last.map((d) => whyOpen(entry.finding, d)).find(Boolean) : whyOpen(entry.finding, undefined);
}

for (const [id, entry] of findings) {
  const why = openBecause(id, entry);
  if (why) problems.push(`open ${id} [${entry.finding.severity}] ${entry.finding.title ?? ''}: ${why}`);
}

const at = head !== null && base !== null ? reviewedHead(head, base, reviews) : head;
const wanted = base === null ? null : commitsBetween(base, at);
assertNoneLeftOut(files, wanted);
if (at !== null && !reviews.some((r) => sameCommit(r.head, at))) {
  const own = rounds.some((r) => r.kind === 'self' && sameCommit(r.head, at));
  problems.push(`commit ${at.slice(0, 7)} has not been reviewed${own ? ': a self review needs a person to agree' : ''}`);
}
if (wanted !== null) {
  const seen = new Set(reviews.flatMap((r) => [...(r.range ?? [])]));
  const missed = wanted.filter((c) => !seen.has(c) && !isUntouchedBaseMerge(c, base));
  if (missed.length) problems.push(`${missed.length} commit(s) in no reviewed range, for example ${missed[0].slice(0, 7)}`);
}
for (const gap of rounds.filter((r) => !r.clean && !isCleared(r, reviews, at, wanted))) {
  for (const { id, what } of gap.declined) {
    const why = openBecause(id, unjudged.get(id));
    if (why) problems.push(`not judged ${id}: ${what} (${gap.name}): ${why}`);
  }
  if (gap.bare) problems.push(`not judged: the verdict is not-ready and no reason is given (${gap.name})`);
}

const lines = [
  ...problems,
  ...[...closed].filter(([, d]) => d.status !== 'fixed').map(([id, d]) => `${d.status} ${id}: ${d.ruling ?? d.evidence ?? d.reason ?? ''}`),
  `${findings.size} finding(s), ${problems.length ? `NOT CLOSED (${problems.length})` : 'closed'}`,
];
process.stdout.write(`${lines.map((l) => visibleLine(l)).join('\n')}\n`);
process.exit(problems.length ? 1 : 0);
