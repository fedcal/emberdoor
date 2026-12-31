/**
 * Was the work reviewed by who should (ROADMAP M111, REQ-CONS-ORG-013 to -016, -046)? Node standard library
 * only. It reads the matrix of the project, git, the plan, the action ledger and the artifacts of the
 * engagement, and writes nothing.
 *
 *   reviewRows(doc, { root, rules, waves })   one row per line of the matrix, each with one state:
 *     not-required         its reason did not happen
 *     satisfied            a passing review by a listed agent that took no part in the work, written after the
 *                          last change, by the agent a hook saw writing it
 *     stale                there is one, older than the last change
 *     blocked              a listed agent said no, or has a serious finding with no later pass
 *     undetermined         a compliance check could not be decided
 *     unverified producer  no hook saw who wrote it: the name in a file is only what the writer chose
 *     missing              nobody listed reviewed it
 *     could-not-measure    nobody can tell whether it is required
 *
 * Only what is committed is seen as a change: reading the working tree can start a program that the project names.
 */

import path from 'node:path';

import { globToRegExp } from './check-kinds.mjs';
import { directory } from './departments.mjs';
import { config, paths } from './emberdoor.mjs';
import { workedOn } from './engagement.mjs';
import { agentsHere, outwardTasks } from './engagement-intake.mjs';
import { shippedScales } from './engagement-rules.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { agentSlug, instant } from './register-values.mjs';
import { runGit } from './safe-git.mjs';
import { checkDisposition } from './scales.mjs';
import { readEvents } from './usage.mjs';

export const FAILING = Object.freeze(['blocked', 'missing', 'stale', 'undetermined', 'unverified producer']);
const GIT_BUFFER = 64 * 1024 * 1024;
const MARK = '\x01';

/** The files committed since the acceptance: path -> the time of the last commit that touched it, in ms. */
function changedSince(root, commit) {
  const text = runGit(root, ['log', '-m', '--relative', '--name-only', '-z', `--format=${MARK}%ct`, `${commit}..HEAD`], { maxBuffer: GIT_BUFFER });
  const out = new Map();
  for (const part of text.split(MARK).slice(1)) {
    const [head, ...rest] = part.split(/[\0\n]/);
    for (const file of rest.filter(Boolean)) out.set(file, Math.max(out.get(file) ?? 0, Number(head) * 1000));
  }
  return out;
}

/** A task of the plan that sends something out, or an irreversible action while the engagement was worked on. */
function irreversibleWork(doc, root) {
  const plan = doc.plan ? JSON.parse(readText(path.join(root, doc.plan)).replace(/^\uFEFF/, '')) : null;
  if (plan && outwardTasks(plan).length) return { fired: true, at: 0 };
  const file = path.join(paths(root).base, 'audit', 'actions.jsonl');
  const kept = Boolean(entry(file));
  const rows = kept ? readText(file).split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } }) : [];
  if (rows.some((r) => !r)) return { unknown: 'a line of the action ledger cannot be read' };
  const during = workedOn(doc);
  const mine = rows.filter((r) => r.class === 'irreversible' && during.some(([from, to]) => instant(r.ts) >= from && (to === null || instant(r.ts) <= to)));
  if (mine.length) return { fired: true, at: 0 };
  // A ledger that is switched on and has no file yet: nothing outward was done.
  return plan || kept || config(root).business?.actionLedger === true ? { fired: false } : { unknown: 'the engagement names no plan, and no action ledger is kept' };
}

/** What the triggers need, read once and only when a row asks for it. */
function facts(doc, root, rules) {
  const once = (make) => { let kept; return () => (kept ??= make()); };
  const commit = (doc.history ?? []).find((h) => h.to === 'accepted')?.commit;
  const changes = once(() => {
    if (!commit) return { unknown: 'the commit at the acceptance was not recorded' };
    try { return { files: changedSince(root, commit) }; } catch { return { unknown: 'git cannot list what changed since the acceptance' }; }
  });
  return { changes, irreversible: once(() => irreversibleWork(doc, root)), rules };
}

function byPaths(globs, { changes }) {
  const { files, unknown } = changes();
  if (unknown) return { unknown };
  const patterns = globs.map(globToRegExp);
  const hit = [...files].filter(([f]) => patterns.some((p) => p.test(f)));
  return hit.length ? { fired: true, at: Math.max(...hit.map(([, at]) => at)) } : { fired: false };
}

const TRIGGER = {
  paths: (globs, f) => byPaths(globs, f),
  setting: (key, f) => (f.rules.values[key] ? byPaths(f.rules.values[key], f) : { unknown: `no paths are set (${key} in the rules of the project)` }),
  touches: (events, _f, doc) => ({ fired: events.some((e) => (doc.touches ?? []).includes(e)), at: 0 }),
  irreversible: (_v, f) => f.irreversible(),
  boundary: (_v, _f, doc) => ({ fired: (doc.boundary ?? []).length > 0, at: 0 }),
};

/** One reason is enough; with none, one that could not be read leaves the answer open. */
function required(row, f, doc) {
  if (row.independent && f.rules.values.qualityReview !== 'auto') return { fired: f.rules.values.qualityReview === 'always', at: 0 };
  const all = Object.entries(row.when).map(([kind, v]) => TRIGGER[kind](v, f, doc));
  const fired = all.filter((t) => t.fired);
  if (fired.length) return { fired: true, at: Math.max(...fired.map((t) => t.at)) };
  return all.find((t) => t.unknown) ?? { fired: false };
}

/* ------------------------------------------------------------ who reviewed */

/** `emberdoor-dev:accessibility-engineer.review` -> { name, signed }: an agent signs a review under its own name. */
export function signer(producedBy) {
  const [, base, signed] = /^(.*?)(\.review)?$/.exec(String(producedBy ?? '').replace(/\s+/g, ' '));
  return { name: agentSlug(base), signed: Boolean(signed) };
}
export const isReview = (d) => /^review\.v\d+$/.test(d.schema) && ['pass', 'pass-with-comments', 'block'].includes(d.verdict);
const isCheck = (d) => d.schema === 'compliance-check.v1';
export const isSerious = (d) => d.schema === 'finding.v1' && ['critical', 'high'].includes(d.severity) && d.verdict !== 'refuted';

/** The writes a hook saw: `<file> <sha256>` -> the events. */
export const witnesses = (root) => Map.groupBy(readEvents(root).filter((e) => e.kind === 'artifact_written' && typeof e.observed === 'string'), (e) => `${e.file} ${e.sha256}`);

/** What the checks of one agent say together: no evidence is never a pass. */
function checksState(docs) {
  const all = docs.map((d) => d.status);
  if (all.includes('non-compliant')) return 'blocked';
  return all.every((s) => ['compliant', 'not-applicable'].includes(s)) ? 'satisfied' : 'undetermined';
}

/** Is this something its author did for the work, and not an opinion about it? */
function took(x, row, matrix) {
  // What it wrote in the wave of the review of the whole work is that review, not part of the work.
  return row.independent ? !/^[^/]+\.quality-review\//.test(x.f.file) : !matrix.assessmentContracts.includes(x.d.schema);
}

/** What one listed agent said, and whether it counts. `at`: the last change that made the review necessary. */
export function assess(agent, how, row, { files, at, seen, matrix }) {
  const name = agentSlug(agent.split(':')[1]);
  const mine = files.flatMap((f) => f.docs.map((d) => ({ f, d, by: signer(d.producedBy) }))).filter((x) => x.by.name === name).sort((a, b) => a.f.at - b.f.at);
  const reviews = mine.filter((x) => isReview(x.d) && (how === 'native' || x.by.signed));
  // The last word on each control: a control that was fixed and looked at again is not held against the work.
  const checks = how === 'native' ? [...new Map(mine.filter((x) => isCheck(x.d)).map((x) => [x.d.controlId, x])).values()] : [];
  const last = reviews.at(-1);
  const given = [
    ...(last ? [{ state: last.d.verdict === 'block' ? 'blocked' : 'satisfied', from: [last] }] : []),
    ...(checks.length ? [{ state: checksState(checks.map((c) => c.d)), from: checks }] : []),
  ];
  const from = given.flatMap((g) => g.from);
  const said = { why: name, first: reviews.length ? reviews[0].d.verdict !== 'block' : null };
  const when = Math.max(0, ...from.map((x) => x.f.at));
  if (mine.some((x) => isSerious(x.d) && x.f.at > when) || given.some((g) => g.state === 'blocked')) return { ...said, state: 'blocked' };
  if (!given.length) return { state: 'missing' };
  // A pass that no hook saw being written does not lift a no: anybody can write a file with a name in it.
  const known = from.every((x) => (seen.get(`${x.f.file} ${x.f.sha256}`) ?? []).some((e) => agentSlug(e.observed) === name));
  if (!known && mine.some((x) => isSerious(x.d) || (reviews.includes(x) && x.d.verdict === 'block'))) return { ...said, state: 'blocked', why: `${name}: no hook saw who wrote the later pass` };
  if (given.some((g) => g.state === 'undetermined')) return { ...said, state: 'undetermined' };
  const others = mine.filter((x) => x.f.at <= when && !from.includes(x));
  if (matrix.neverEligible.includes(name) || others.some((x) => took(x, row, matrix))) return { ...said, state: 'missing', took: true, seen: known, why: `reviewer took part: ${name}` };
  if (when < at) return { ...said, state: 'stale' };
  return { ...said, state: known ? 'satisfied' : 'unverified producer' };
}

const BEST = ['satisfied', 'unverified producer', 'stale', 'undetermined', 'missing'];

/** One group: a no from any of its agents stands; otherwise the best answer counts. */
function group(agents, row, ctx) {
  const all = Object.entries(agents);
  const here = all.filter(([a]) => ctx.enabled(a.split(':')[0]));
  if (!here.length && row.independent) return { state: 'could-not-measure', why: 'no eligible reviewer is enabled here' };
  if (!here.length) return { state: 'missing', why: `department not enabled: ${[...new Set(all.map(([a]) => a.split(':')[0]))].join(', ')}` };
  const said = here.map(([a, how]) => assess(a, how, row, ctx));
  const rank = (r) => BEST.indexOf(r.state) * 2 + (r.why ? 0 : 1);
  const best = said.find((r) => r.state === 'blocked') ?? said.toSorted((a, b) => rank(a) - rank(b))[0];
  return { state: best.state, why: best.why ?? here.map(([a]) => a).join(' or '), took: said.some((r) => r.took), first: said.map((r) => r.first).find((x) => typeof x === 'boolean') };
}

const WORST = ['blocked', 'could-not-measure', 'missing', 'undetermined', 'stale', 'unverified producer', 'satisfied'];

export function reviewRows(doc, { root, rules, waves, ...where }) {
  const f = facts(doc, root, rules);
  const { rows } = directory({ root, ...where });
  const ctx = { files: waves.flatMap((w) => w.files), seen: witnesses(root), matrix: rules.matrix, enabled: (id) => Boolean(rows.find((r) => r.id === id)?.enabled) };
  const [scales, { scale }] = [shippedScales(), config(root)];
  return rules.matrix.rows.map((row) => {
    const base = { id: row.id, about: row.about, disposition: checkDisposition(scales, scale, row.domain) };
    let need;
    try { need = required(row, f, doc); } catch (e) { need = { unknown: `what the engagement names cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})` }; }
    if (need.unknown) return { ...base, state: 'could-not-measure', why: need.unknown };
    if (!need.fired) return { ...base, state: 'not-required' };
    const groups = row.reviewers.map((g) => group(g, row, { ...ctx, at: need.at }));
    const worst = groups.toSorted((a, b) => WORST.indexOf(a.state) - WORST.indexOf(b.state))[0];
    const firsts = groups.map((g) => g.first).filter((x) => typeof x === 'boolean');
    return { ...base, state: worst.state, why: worst.why, ...(groups.some((g) => g.took) ? { took: true } : {}), ...(firsts.length ? { firstPass: firsts.every(Boolean) } : {}) };
  });
}

/** For each review that is needed, or may be: who can do it, group by group, and why another one cannot. */
export function signOffs(doc, { root, rules, waves, ...where }) {
  const { rows } = directory({ root, ...where });
  const here = new Set(agentsHere(where.pluginsDir ? { pluginsDir: where.pluginsDir } : {}).map((a) => `${a.plugin}:${a.name}`));
  const files = waves.flatMap((w) => w.files.flatMap((f) => f.docs.map((d) => ({ f, d, name: signer(d.producedBy).name }))));
  const cannot = (department, agent, row) => {
    if (!rows.find((r) => r.id === department)?.enabled) return 'its department is not enabled';
    if (!here.has(`${department}:${agent}`)) return 'is not installed';
    if (rules.matrix.neverEligible.includes(agent)) return 'never reviews';
    return files.some((x) => x.name === agent && took(x, row, rules.matrix)) ? 'took part in the work' : null;
  };
  return reviewRows(doc, { root, rules, waves, ...where }).filter((r) => r.state !== 'not-required').map((r) => {
    const row = rules.matrix.rows.find((m) => m.id === r.id);
    const reviewers = row.reviewers.map((g) => Object.keys(g).map((a) => a.split(':')).map(([department, agent]) => ({ department, agent, why: cannot(department, agent, row) })));
    return { id: r.id, about: r.about, state: r.state, reviewers };
  });
}
