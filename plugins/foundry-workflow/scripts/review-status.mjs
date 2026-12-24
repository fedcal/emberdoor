#!/usr/bin/env node
/**
 * Says whether a branch's review rounds leave anything open.
 *
 *   node review-status.mjs [--head <sha> [--base <ref>]] <review.json>...
 *
 * A round is one directory, named <branch>-<head7>[-r<N>]: code-reviewer.json (or
 * person-review.json for a person's comments) and, beside it, receive-review.json, the copy that
 * records dispositions. A later round is one on a commit that contains this one, or the
 * same commit with a higher N. The order of the arguments does not matter.
 *
 * Contract:
 *   1. No finding is dropped: the findings of all files count, and one with no disposition is open.
 *   2. A disposition counts only with its evidence: fixed needs testName, rejected evidence,
 *      parked ruling and decidedBy, deferred reason.
 *   3. A critical or high finding stays open when deferred, or parked by anyone but a human.
 *   4. Only a round with code-reviewer.json reviews commits: a person's comments add findings but
 *      cover nothing and clear nothing. With --head, such a round must have reviewed that commit. With --base too, every commit of
 *      base..head, merges included, must lie in the range of some round. One exception: a merge
 *      of a commit already in --base whose tree equals the automatic merge of its parents needs
 *      no review. A conflict, a hand edit, or a merge of anything else does.
 *   5. A disposition counts from the round of its finding or a later one. A later round that
 *      reports the finding again reopens it. Several that count must all close it.
 *   6. A round that lists something in declinedToJudge, or says not-ready with no finding at all,
 *      blocks until a later round whose range holds all of its range lists nothing. When its
 *      commit is no longer in --head, a clean round of --head over all of base..head clears it.
 *   7. A round directory next to a given one, holding a review that was not given, is not a pass
 *      when it carries the same branch name or, with --base, reviewed a commit of base..head.
 * Exit 0 closed, 1 something is open, 2 could not tell (never treat 2 as a pass): an unreadable
 * file, two commits in one directory, an empty base..head, a git that cannot recompute a merge
 * (needs 2.38). It reads what the files say; it does not run the tests they name. Recomputing a
 * merge writes tree objects and runs a merge driver the repository configures for those paths.
 * Node standard library only.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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

function whyOpen(finding, disposition) {
  if (!disposition) return 'no disposition';
  const missing = NEEDS[disposition.status].filter((k) => !filled(disposition[k]));
  if (missing.length) return `${disposition.status} without ${missing.join(' and ')}`;
  if (!BLOCKING.has(finding.severity)) return null;
  if (disposition.status === 'deferred') return `a ${finding.severity} finding cannot be deferred`;
  if (disposition.status === 'parked' && disposition.decidedBy !== 'human') return `a ${finding.severity} finding needs a human to park it`;
  return null;
}

const GIT = ['-c', 'core.fsmonitor=false'];
const git = (...args) => execFileSync('git', [...GIT, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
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
    const ranges = docs.map((d) => (isSha(d.base) ? attempt('rev-list', `${d.base}..${d.head}`) : null));
    const declined = [...new Set(docs.flatMap((d) => d.declinedToJudge ?? []))];
    const bare = docs.some((d) => d.mergeVerdict === 'not-ready') && !docs.some((d) => d.findings.length);
    return {
      name,
      docs,
      reviewer: files.some((f) => path.resolve(f) === path.join(dir, 'code-reviewer.json')),
      head: docs[0].head,
      n: Number(/-r(\d+)$/.exec(name)?.[1] ?? 1),
      range: ranges.includes(null) || !ranges.flat().length ? null : new Set(ranges.flat()),
      gaps: declined.length || !bare ? declined : ['the verdict is not-ready and no reason is given'],
    };
  });
}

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

function dispositionsOf(rounds, findings) {
  const all = [];
  for (const round of rounds) {
    for (const [status, entries] of round.docs.flatMap((d) => Object.entries(d.dispositions ?? {}))) {
      if (!Object.hasOwn(NEEDS, status) || !Array.isArray(entries)) unknown(`unknown disposition "${status}"`);
      for (const entry of entries) {
        if (!findings.has(entry?.findingId)) unknown(`a disposition names no known finding: ${entry?.findingId}`);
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
  const r = spawnSync('git', [...GIT, 'merge-tree', '--write-tree', first, other], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status === 1) return false; // a conflict: somebody resolved it
  if (r.status !== 0) unknown(`git cannot recompute the merge ${commit.slice(0, 7)} (needs git 2.38 or later)`);
  return r.stdout.split('\n')[0] === attempt('rev-parse', `${commit}^{tree}`)?.[0];
}

/** --head less the untouched merges of the base on top of it that no round reviewed. */
function reviewedHead(head, base, rounds) {
  let at = attempt('rev-parse', '--verify', '--quiet', '--end-of-options', `${head}^{commit}`)?.[0];
  if (!at) unknown(`git cannot read ${head.slice(0, 7)}`);
  while (!rounds.some((r) => r.reviewer && sameCommit(r.head, at)) && isUntouchedBaseMerge(at, base)) at = git('rev-parse', `${at}^1`).trim();
  return at;
}

function commitsBetween(base, head) {
  const wanted = attempt('rev-list', '--end-of-options', `${base}..${head}`);
  if (!wanted) unknown(`git cannot list ${base}..${head.slice(0, 7)}`);
  if (!wanted.length) unknown(`no commit between ${base.slice(0, 7)} and ${head.slice(0, 7)}: pass the commit the work started from`);
  return wanted;
}

function isCleared(gap, rounds, head, wanted) {
  const holds = (round, commits) => round.range !== null && commits.every((c) => round.range.has(c));
  const rewritten = wanted !== null && !contains(head, gap.head);
  return rounds.some((clean) => clean.reviewer && !clean.gaps.length && (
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
      for (const file of ['code-reviewer.json', 'person-review.json', 'receive-review.json']) {
        const other = path.join(path.dirname(dir), name, file);
        if (!given.has(other) && fs.existsSync(other) && (sibling.test(name) || onBranch(other))) unknown(`${name}/${file} was not given`);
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
const findings = findingsOf(rounds);
const dispositions = dispositionsOf(rounds, findings);
const closed = new Map();
const problems = [];
for (const [id, entry] of findings) {
  const last = standing(id, entry, dispositions);
  const why = last.length ? last.map((d) => whyOpen(entry.finding, d)).find(Boolean) : whyOpen(entry.finding, undefined);
  if (why) problems.push(`open ${id} [${entry.finding.severity}] ${entry.finding.title ?? ''}: ${why}`);
  if (last.length) closed.set(id, last[0]);
}

const at = head !== null && base !== null ? reviewedHead(head, base, rounds) : head;
const wanted = base === null ? null : commitsBetween(base, at);
assertNoneLeftOut(files, wanted);
const reviews = rounds.filter((r) => r.reviewer);
if (at !== null && !reviews.some((r) => sameCommit(r.head, at))) problems.push(`commit ${at.slice(0, 7)} has not been reviewed`);
if (wanted !== null) {
  const seen = new Set(reviews.flatMap((r) => [...(r.range ?? [])]));
  const missed = wanted.filter((c) => !seen.has(c) && !isUntouchedBaseMerge(c, base));
  if (missed.length) problems.push(`${missed.length} commit(s) in no reviewed range, for example ${missed[0].slice(0, 7)}`);
}
for (const gap of rounds.filter((r) => r.gaps.length && !isCleared(r, rounds, at, wanted))) {
  problems.push(...gap.gaps.map((t) => `not judged: ${t} (${gap.name})`));
}

const lines = [
  ...problems,
  ...[...closed].filter(([, d]) => d.status !== 'fixed').map(([id, d]) => `${d.status} ${id}: ${d.ruling ?? d.evidence ?? d.reason ?? ''}`),
  `${findings.size} finding(s), ${problems.length ? `NOT CLOSED (${problems.length})` : 'closed'}`,
];
process.stdout.write(`${lines.join('\n')}\n`);
process.exit(problems.length ? 1 : 0);
