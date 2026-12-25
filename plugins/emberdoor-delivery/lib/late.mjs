/**
 * Facts that arrived after later steps were recorded. Pure functions. Node standard library only.
 *
 * A fact is named by its reference and its time, because several facts share a reference: every state of
 * an item, every commit of a change. A fact with no reference of its own has the one of what holds it.
 *
 *   sources = { facts, releases: [{ id, steps }] }   what the platforms give, and for a task the recorded
 *                                                    steps of the releases that carry it
 *   datedIn(sources)       -> [{ kind, ref, at, field, fact }]   every fact that can be named
 *   without(sources, late) -> the sources as they were before the facts in `late` arrived
 *   lateEvidence(sources, late) -> [entry] | null   the facts as evidence; null when one is not there
 *   requestIn(tenant, subject, upTo) -> the request of the delivery file about this very record, or null
 *   releaseFacts(releases) -> [{ id, to, at, ref }]  the steps that count, as facts for a task
 */
import { verdictOf } from './facts.mjs';
import { counting, entries, isReconciled } from './history.mjs';

/** The kind of evidence for each list of facts. */
const KINDS = {
  items: 'item', branches: 'branch', changes: 'change', heads: 'commit', bases: 'commit', merged: 'change', closed: 'change', candidates: 'candidate',
  tests: 'test', deployments: 'deployment', observations: 'observation', decisions: 'decision', displaced: 'release', successors: 'release',
  analyses: 'analysis', texts: 'text', approvals: 'approval',
};
const isObject = (v) => v !== null && typeof v === 'object';
const isNamed = (late, ref, at) => late.some((l) => l.ref === ref && l.at === at);
export const releaseRef = (id) => `release/${id}`;

/** Every fact below the root. The root itself, a release, is what the record is about and cannot be late. */
function walk(value, ref, field, root) {
  if (Array.isArray(value)) return value.flatMap((v) => walk(v, ref, field, false));
  if (!isObject(value)) return [];
  const own = value.ref ?? ref;
  const here = !root && typeof value.at === 'string' && KINDS[field] ? [{ kind: KINDS[field], ref: own, at: value.at, field, fact: value }] : [];
  return [...here, ...Object.entries(value).flatMap(([k, v]) => walk(v, own, k, false))];
}

export function datedIn({ facts, releases }) {
  const restarted = releases.flatMap((r) => r.steps.filter(isReconciled).map((s) => ({ kind: 'release', ref: releaseRef(r.id), at: s.at, field: 'releases', fact: {} })));
  return [...walk(facts, null, null, true), ...restarted];
}

function drop(value, late, ref) {
  const own = value.ref ?? ref;
  const gone = (v) => isObject(v) && !Array.isArray(v) && typeof v.at === 'string' && isNamed(late, v.ref ?? own, v.at);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => {
    if (gone(v)) return [k, null];
    if (Array.isArray(v)) return [k, v.filter((x) => !gone(x)).map((x) => (isObject(x) ? drop(x, late, own) : x))];
    return [k, isObject(v) ? drop(v, late, own) : v];
  }));
}

/** A release that was computed again is, before that, the release with the steps it had then. */
function before(release, late) {
  const i = release.steps.findIndex((s) => isReconciled(s) && isNamed(late, releaseRef(release.id), s.at));
  return i < 0 ? release : { ...release, steps: release.steps.slice(0, i) };
}

export const without = (sources, late) => (late.length ? { facts: drop(sources.facts, late, null), releases: sources.releases.map((r) => before(r, late)) } : sources);

function entryOf({ kind, ref, at, field, fact }) {
  const status = kind === 'test' ? verdictOf(fact) : fact.status ?? fact.kind ?? fact.state ?? fact.answer ?? (['merged', 'closed'].includes(field) ? field : undefined);
  const keep = { status, commit: fact.commit, tree: fact.tree, environment: fact.environment, enforcement: fact.enforcement, account: fact.by ?? fact.assignee, digests: fact.digests };
  return { kind, ref, at, ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined && v !== null)) };
}

export function lateEvidence(sources, late) {
  const all = datedIn(sources);
  const found = late.map((l) => all.filter((f) => f.ref === l.ref && f.at === l.at));
  return found.every((f) => f.length) ? found.flat().map(entryOf) : null;
}

export function requestIn(tenant, { kind, id }, upTo) {
  return (tenant.reconciliations ?? []).find((r) => r.subject.kind === kind && r.subject.id === id && r.upTo === upTo) ?? null;
}

/** A release that does not list the task (lib/production.mjs) says one thing to it: that it is live. */
export const releaseFacts = (releases) => [...releases].sort((a, b) => (a.steps[0].at < b.steps[0].at ? -1 : 1))
  .flatMap((r) => entries(counting(r.steps)).filter((s) => r.listed !== false || s.to === 'live')
    .map((s) => ({ id: r.id, to: s.to, at: s.at, ref: releaseRef(r.id), listed: r.listed !== false })));
