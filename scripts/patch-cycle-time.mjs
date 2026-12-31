#!/usr/bin/env node
// How long the released patches took, from the tags and commits of this repository. ROADMAP, Phase 1 gate and T1.
//
//   node scripts/patch-cycle-time.mjs --tags v0.2.2,v0.2.3 [--ahead 3] [--trials 10000] [--json]
//
// Two durations for each patch, because git does not always show when the work began:
//   from its earliest commit      the earliest new commit to the tag. Work squashed into one commit looks too short
//   from the commit it was built on   the parent of that commit to the tag. A branch that was rebased looks too short here too
// So neither is a ceiling. Percentiles are by nearest rank: each one is a duration that happened. --ahead draws that many
// patches, one after the other, from the second column, with replacement. Days are of the calendar, not of work.
//
// Exit 0: measured. 2: a tag or its history is not here, or the use is wrong. There is no 1: a duration is not a fault.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runGit } from '../plugins/emberdoor-core/lib/safe-git.mjs';
import { startedDirectly } from './lib/entry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELEASE = /^v(\d+)\.(\d+)\.(\d+)$/;
const HOUR = 3_600_000;
const SEED = 20261231;
export const PERCENTILES = Object.freeze([50, 80, 85, 95]);

/** What cannot be measured, with the reason (exit 2). */
export class Unmeasured extends Error {}

const byVersion = (a, b) => { const [x, y] = [a, b].map((t) => RELEASE.exec(t).slice(1).map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const lines = (text) => text.split('\n').filter(Boolean);
const hours = (from, to) => (Date.parse(to) - Date.parse(from)) / HOUR;

/** One released patch: { tag, after, commits, first, base, tagged, fromFirst, fromBase }. Durations in hours. */
function measure(git, tag, all) {
  const after = all[all.indexOf(tag) - 1];
  if (!all.includes(tag)) throw new Unmeasured(`${tag} is not a release tag of this clone`);
  if (!after) throw new Unmeasured(`${tag} is the first release: nothing says where its work began`);
  const commits = lines(git(['log', '--format=%H %aI', `${after}..${tag}`])).map((l) => l.split(' ')).sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]));
  if (!commits.length) throw new Unmeasured(`${tag} holds no commit that ${after} does not`);
  const [[hash, first]] = commits;
  const parent = lines(git(['log', '-1', '--format=%P', hash]))[0]?.split(' ')[0];
  if (!parent) throw new Unmeasured(`${tag}: the commit before ${hash.slice(0, 9)} is not in this clone`);
  const base = git(['log', '-1', '--format=%cI', parent]).trim();
  const tagged = git(['for-each-ref', '--format=%(creatordate:iso-strict)', `refs/tags/${tag}`]).trim();
  const fromFirst = hours(first, tagged);
  if (fromFirst < 0) throw new Unmeasured(`${tag} is dated before its earliest commit`);
  return { tag, after, commits: commits.length, first, base, tagged, fromFirst, fromBase: Math.max(fromFirst, hours(base, tagged)) };
}

export function patches(root, tags) {
  const git = (args) => runGit(root, args);
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') throw new Unmeasured('this clone is shallow: fetch the whole history first');
  const all = lines(git(['tag', '--list'])).filter((t) => RELEASE.test(t)).sort(byVersion);
  return tags.map((tag) => measure(git, tag, all));
}

/** The nearest-rank percentile: the smallest measured value that p percent of them do not pass. */
export function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}
export const spread = (values) => Object.fromEntries(PERCENTILES.map((p) => [`p${p}`, percentile(values, p)]));

/** mulberry32: the same seed gives the same draws, so that a published figure can be made again. */
function draws(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}

/** How long `ahead` patches would take, one after the other, if each took as long as one of those measured. */
export function forecast(values, { ahead, trials, seed = SEED }) {
  const next = draws(seed);
  const one = () => Array.from({ length: ahead }, () => values[Math.floor(next() * values.length)]).reduce((a, b) => a + b, 0);
  return { ahead, trials, seed, ...spread(Array.from({ length: trials }, one)) };
}

export function report(root, { tags, ahead, trials }) {
  const rows = patches(root, tags);
  return { rows, fromFirst: spread(rows.map((r) => r.fromFirst)), fromBase: spread(rows.map((r) => r.fromBase)), ...(ahead ? { forecast: forecast(rows.map((r) => r.fromBase), { ahead, trials }) } : {}) };
}

const shown = (h) => (h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`);
const cells = (all) => `| ${all.join(' | ')} |`;
function text({ rows, fromFirst, fromBase, forecast: next }) {
  const spreadRow = (name, s) => cells([name, ...PERCENTILES.map((p) => shown(s[`p${p}`]))]);
  return [
    cells(['Patch', 'Commits', 'Earliest commit', 'Built on', 'Tagged', 'From its earliest commit', 'From the commit it was built on']), cells(Array(7).fill('---')),
    ...rows.map((r) => cells([r.tag.slice(1), r.commits, r.first, r.base, r.tagged, shown(r.fromFirst), shown(r.fromBase)])), '',
    cells([`${rows.length} patches`, ...PERCENTILES.map((p) => `p${p}`)]), cells(Array(5).fill('---')), spreadRow('From its earliest commit', fromFirst), spreadRow('From the commit it was built on', fromBase),
    ...(next ? [spreadRow(`${next.ahead} patches in a row (${next.trials} draws, seed ${next.seed})`, next)] : []),
  ].join('\n');
}

const USE = 'use: patch-cycle-time.mjs --tags vX.Y.Z,... [--ahead 1 to 100] [--trials 1000 to 100000] [--json]';
function options(argv) {
  const out = { tags: [], ahead: 0, trials: 10_000, json: false };
  const whole = (value, low, high) => { const n = /^\d+$/.test(value ?? '') ? Number(value) : NaN; if (!(n >= low && n <= high)) throw new Unmeasured(USE); return n; };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') out.json = true;
    else if (argv[i] === '--tags') out.tags = [...new Set(String(argv[(i += 1)] ?? '').split(',').filter(Boolean))];
    else if (argv[i] === '--ahead') out.ahead = whole(argv[(i += 1)], 1, 100);
    else if (argv[i] === '--trials') out.trials = whole(argv[(i += 1)], 1000, 100_000);
    else throw new Unmeasured(USE);
  }
  if (!out.tags.length || !out.tags.every((t) => RELEASE.test(t))) throw new Unmeasured(USE);
  return out;
}

export function main(argv, { root = ROOT, print = console.log, warn = console.error } = {}) {
  try {
    const asked = options(argv);
    const found = report(root, asked);
    print(asked.json ? JSON.stringify(found, null, 2) : text(found));
    return 0;
  } catch (error) {
    warn(`not measured: ${error instanceof Unmeasured ? error.message : `git does not answer (${error.code ?? error.message})`}`);
    return 2;
  }
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
