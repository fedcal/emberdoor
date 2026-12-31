/**
 * The end of a piece of work, and what many of them have in common (ROADMAP M114, REQ-CONS-ORG-026 to -030).
 * Node standard library only.
 *
 *   indicators(doc, state, { root, rows })   seven figures, each with its two numbers; null when one is not known
 *   snapshotOf(doc, ...)                     what is kept when the blackboard is gone
 *   keepSnapshot(root, snapshot), readSnapshot(root, id)
 *   copyArtifacts(root, snapshot)            the files themselves, where the project asks for them
 *   recurring(root, { items, atLeast })      causes that are in at least that many closed engagements
 */

import crypto from 'node:crypto';
import path from 'node:path';

import { queue } from './decisions.mjs';
import { paths } from './emberdoor.mjs';
import { FOLDER } from './engagement.mjs';
import { withWaivers } from './engagement-decisions.mjs';
import { gatesOf } from './engagement-gates.mjs';
import { taught } from './engagement-learning.mjs';
import { FAILING, reviewRows } from './engagement-reviews.mjs';
import { wavesOf } from './engagement-state.mjs';
import { entry, readBytes, readText, why } from './read-whole.mjs';
import { DAY_MS, instant, isObject, printJson } from './register-values.mjs';
import { safeWrite } from './safe-write.mjs';

/** The lines of the matrix, with the waivers of the person. */
export const reviewsOf = (root, doc, rules) => withWaivers(reviewRows(doc, { root, rules, waves: wavesOf(root, doc.id) }), doc.id, queue(root).items);

const median = (all) => { const s = all.toSorted((a, b) => a - b); const m = s.length / 2; return Number.isInteger(m) ? (s[m - 1] + s[m]) / 2 : s[Math.floor(m)]; };
const part = (name, value, of, unit) => ({ name, value, of, n: of, unit });

/** Days between a question of these waves and the person's answer to it. */
function answerDays(waves, root) {
  const at = new Map(waves.flatMap((w) => w.files.map((f) => [f.file, f.at])));
  return queue(root, undefined, { engagements: false }).items.filter((i) => i.decision).flatMap((i) => {
    const asked = [...at].find(([file]) => i.subject.split('#')[0].endsWith(`/${file}`))?.[1];
    return asked === undefined ? [] : [Math.max(0, (instant(i.decision.at) - asked) / DAY_MS)];
  });
}

/** Figures about the work, never about a person, and with no target: a figure with a target is soon worked for. */
export function indicators(doc, state, { root, rows, waves }) {
  const tokens = state.spend?.tokens ?? null;
  const reviewed = rows.filter((r) => typeof r.firstPass === 'boolean');
  const days = answerDays(waves, root);
  return [
    ...(state.spend?.departments ?? []).map((d) => part(`share of ${d.id}`, d.tokens, tokens, 'tokens')),
    ...(state.spend ? [] : [part('share by department', null, null, 'no usage record names it')]),
    part('tokens for each deliverable', tokens, doc.deliverables?.length ?? 0, 'deliverables'),
    part('reviews passed the first time', reviewed.filter((r) => r.firstPass).length, reviewed.length, 'reviewed lines'),
    part('agents that left an artifact', null, null, 'orchestration report not available: how many were sent out is not recorded for an engagement'),
    part('days until an answer, median', days.length ? Math.round(median(days) * 10) / 10 : null, days.length, 'answers'),
    part('oldest unanswered hand-over, in days', state.handoffs.length ? Math.max(...state.handoffs.map((h) => h.days)) : null, state.handoffs.length, 'unanswered'),
    part('budget used', tokens, state.budget, 'tokens'),
  ];
}

export function indicatorLine({ name, value, of, unit }) {
  if (of === 0) return `${name}: could not measure (none to count: no ${unit})`;
  if (value === null || of === null) return `${name}: could not measure (${of === null && value === null ? unit : 'one of the two numbers is not known'})`;
  if (/share|budget|passed/.test(name)) return `${name}: ${value} of ${of} ${unit}`;
  if (/deliverable/.test(name)) return `${name}: ${Math.round(value / of)} (${value} tokens, ${of} deliverables)`;
  return `${name}: ${value} (${of} ${unit})`;
}

/** What went wrong in this engagement, as names that can be found again in another one. */
function causesOf(waves, rows, gates) {
  const docs = waves.flatMap((w) => w.files.flatMap((f) => f.docs));
  const found = [...docs, ...docs.flatMap((d) => (Array.isArray(d.findings) ? d.findings : []))].filter((d) => isObject(d) && typeof d.category === 'string' && d.category.trim() && d.verdict !== 'refuted');
  return [...new Set([
    ...gates.failed.map((k) => `gate failed: ${k}`),
    ...found.map((d) => `finding: ${d.category.trim().toLowerCase()}`),
    ...rows.filter((r) => r.state === 'waived').map((r) => `waived review: ${r.id}`),
    ...rows.filter((r) => FAILING.includes(r.state)).map((r) => `review not done: ${r.id}`),
  ])];
}

export function snapshotOf(doc, state, { root, rows, waves, knowledge, commits, switchedOff = [] }) {
  const gates = gatesOf(root, doc.id);
  return {
    gates, engagement: doc.id, closed: doc.closed, knowledge, commits, switchedOff,
    artifacts: waves.flatMap((w) => w.files.map((f) => ({ file: f.file, sha256: f.sha256, schemas: [...new Set(f.docs.map((d) => d.schema))] }))),
    reviews: rows, unreviewed: rows.filter((r) => FAILING.includes(r.state) || r.state === 'could-not-measure').map((r) => r.id),
    causes: causesOf(waves, rows, gates), indicators: indicators(doc, state, { root, rows, waves }), state,
  };
}

const place = (root, id) => path.join(paths(root).base, FOLDER, `${id}.closure.json`);
export const keepSnapshot = (root, s) => safeWrite(root, place(root, s.engagement), `${printJson(s)}\n`);

/** Before the record is written: a file that changed since it was listed stops the closing. */
export function copyArtifacts(root, { engagement, artifacts }) {
  for (const { file, sha256 } of artifacts) {
    const bytes = readBytes(path.join(paths(root).blackboard, file));
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error(`${file} changed while the engagement was closed`);
    safeWrite(root, path.join(paths(root).base, FOLDER, engagement, 'artifacts', file), bytes);
  }
}

/** The snapshot of a closed engagement; throws, with the reason, when there is none that can be read. */
export function readSnapshot(root, id) {
  let s;
  try {
    if (!entry(place(root, id))) throw new Error('is not there');
    s = JSON.parse(readText(place(root, id)));
  } catch (e) { throw new Error(`the closing record of ${id} ${e.message === 'is not there' ? e.message : `cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})`}`); }
  if (!isObject(s) || !Array.isArray(s.causes) || !isObject(s.state) || !isObject(s.knowledge)) throw new Error(`the closing record of ${id} is not one that the command wrote`);
  return s;
}

export function recurring(root, { items, atLeast }) {
  const unmeasured = atLeast ? [] : ['recurrence threshold not set ("recurrence" in the rules of the project)'];
  const read = items.filter((d) => d.status === 'closed').flatMap((d) => { try { return [readSnapshot(root, d.id)]; } catch (e) { unmeasured.push(e.message); return []; } });
  const byCause = Map.groupBy(read.flatMap((s) => [...new Set(s.causes)].map((cause) => ({ cause, id: s.engagement }))), (x) => x.cause);
  return {
    causes: [...byCause].filter(([, all]) => all.length >= atLeast).map(([cause, all]) => ({ cause, engagements: all.map((x) => x.id) })).sort((a, b) => b.engagements.length - a.engagements.length || a.cause.localeCompare(b.cause)),
    closed: read.length, gated: read.filter((s) => s.gates?.looked).length, nothingLearned: read.filter((s) => !taught(s.knowledge)).length, unmeasured,
  };
}
