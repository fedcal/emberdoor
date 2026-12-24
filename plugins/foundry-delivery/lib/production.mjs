/**
 * Which releases brought a task to production, and on which one it rests. Pure functions. Node standard
 * library only.
 *
 * The first release that goes live with the task delivers it. When a result stands against that one, a
 * newer release answers for the task: one that is live and holds the change that was merged. A task rests
 * on the newest live release that holds its change, or on the first one when there is no such release. What
 * stands against the release it rests on stands against the task, and nothing else does.
 *
 * `releases` = [{ id, steps, problems, listed }]: `listed` is false for one that does not name the task.
 * `holds(fact, since)` -> 'yes' | 'no' | 'unknown' asks git whether the release of that fact has every change
 * that the task merged before it was live, and after `since` (lib/contains.mjs).
 *
 *   lists(releaseSteps, id), deliveredBy(steps)   which releases concern a task, from the record
 *   inProduction(facts, { enteredAt, enteredBy }) -> { first, newer }   among the facts of lib/late.mjs
 *   standsAgainst(steps, releases, holds)  -> the problems of the release that the task rests on
 *   asksForNewer(steps, releases)          -> null | { at, since }   a newer release than this could answer
 *   cannotTell(steps, releases, holds)     -> null | id   the release that delivered it, and its commit cannot be read
 *   storyOf(steps, releases, holds)        -> [{ release, at, delivered, problems }]   the ones that went live with it
 */
import { firstOf } from './facts.mjs';
import { counting, reworkSince } from './history.mjs';
import { releaseFacts, releaseRef } from './late.mjs';

const NOBODY = () => 'unknown';

export function inProduction(facts, { enteredAt, enteredBy }) {
  const live = facts.filter((r) => r.to === 'live' && (r.at >= enteredAt || r.ref === enteredBy));
  const first = firstOf(live.filter((r) => r.listed !== false));
  return { first, newer: first ? live.filter((r) => r.at > first.at).sort((a, b) => (a.at < b.at || (a.at === b.at && a.ref < b.ref) ? -1 : 1)) : [] };
}

/** Whether a release lists the task among its items. */
export const lists = (steps, id) => steps[0]?.evidence.some((e) => e.kind === 'item' && e.ref === `item/${id}`) ?? false;
/** The releases that the steps of a task name as the one that delivered it. */
export const deliveredBy = (steps) => new Set(steps.filter((s) => s.to === 'delivered').map((s) => s.cause.ref));

/** Where a task stands that is in a release: `base` delivered it, or was the first one in production. */
function placeOf(steps, releases) {
  const kept = counting(steps);
  const last = kept.at(-1);
  const entered = kept.findLast((s) => s.to === 'in_release');
  if (!entered || !['in_release', 'delivered'].includes(last.to)) return null;
  const { first, newer } = inProduction(releaseFacts(releases), { enteredAt: entered.at, enteredBy: entered.cause.ref });
  const line = first ? [first, ...newer] : [];
  const by = last.to === 'delivered' ? last.cause.ref : null;
  return { last, line, first, by, base: by ? line.find((r) => r.ref === by) : first, since: reworkSince(kept) };
}

const problemsOf = (releases, ref) => {
  const r = releases.find((x) => releaseRef(x.id) === ref);
  return (r?.problems ?? []).map((p) => ({ ...p, release: r.id }));
};

export function standsAgainst(steps, releases, holds = NOBODY) {
  const place = placeOf(steps, releases);
  if (!place) return [];
  const { base, line, last, since } = place;
  const own = problemsOf(releases, base?.ref ?? last.cause.ref);
  if (!own.length || !base) return own;
  const later = line.slice(line.indexOf(base) + 1).map((r) => ({ ...r, has: holds(r, since) })).filter((r) => r.has !== 'no');
  if (later.some((r) => r.has === 'yes' && !problemsOf(releases, r.ref).length)) return [];
  const top = later.at(-1);
  if (!top) return own;
  return top.has === 'yes' ? problemsOf(releases, top.ref) : [{ code: 'unread', release: top.id, test: null, environment: null, ref: top.ref, at: top.at }];
}

export function asksForNewer(steps, releases) {
  const place = placeOf(steps, releases);
  return place?.base && problemsOf(releases, place.base.ref).length ? { at: place.base.at, since: place.since } : null;
}

export function cannotTell(steps, releases, holds) {
  const place = placeOf(steps, releases);
  if (!place?.by || !place.base || place.base === place.first) return null;
  return holds(place.base, place.since) === 'unknown' ? place.base.id : null;
}

export function storyOf(steps, releases, holds = NOBODY) {
  const place = placeOf(steps, releases);
  if (!place) return [];
  const { line, first, by, since } = place;
  return line.filter((r) => r === first || r.ref === by || holds(r, since) === 'yes')
    .map((r) => ({ release: r.id, at: r.at, delivered: r.ref === by, problems: problemsOf(releases, r.ref) }));
}
