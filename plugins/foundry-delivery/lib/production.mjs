/**
 * Which releases brought a task to production, and whose results count for it. Pure functions. Node
 * standard library only.
 *
 * THE RULE. A live release delivers a task when it holds every merged change of the task and nothing stands
 * against it. The earliest such release does it, also when a later one goes wrong. While there is none, one
 * release says what stands against the task: the latest live one that holds the changes or may hold them, or
 * else the first one that was live with the task. What stands against the others stays with them.
 *
 * `releases` = [{ id, steps, problems, listed }]: `listed` is false for one that does not name the task.
 * `holds(fact, { since, first, then })` -> { has: 'yes' | 'no' | 'unknown', missing: [ref of a change] } says whether
 * the release of that fact has every change that the task merged after `since` (lib/holds.mjs). `first` marks the
 * first one that was live with the task. `then` asks only for what was merged before the release was live: a step
 * that is recorded stays true when one more change is merged later.
 *
 *   lists(releaseSteps, id), deliveredBy(steps)   which releases concern a task, from the record
 *   inProduction(facts, { enteredAt, enteredBy }) -> { first, newer }   among the facts of lib/late.mjs
 *   standsAgainst(steps, releases, holds)  -> the problems that keep the task from `delivered`
 *   asksForNewer(steps, releases, holds)   -> null | { at, since }   a newer release than this could answer
 *   missingFrom(steps, releases, holds, without) -> [{ change, release }]   what the live release that misses the least
 *                                             does not have. `without` = [{ id, at }]: live ones that do not hold it all
 *   cannotTell(steps, releases, holds)     -> null | id   the release that delivered it, and its commit cannot be read
 *   storyOf(steps, releases, holds)        -> [{ release, at, delivered, confirmed, problems }]   the ones that went live
 *                                             with it. `confirmed`: what a person said of it (lib/confirmations.mjs), or null
 *   confirmedBy(steps, releases, holds)    -> null | the words of a person that the answer rests on
 *
 * Where git cannot tell, `holds` also says `yes` on the word of a person, with the words in `confirmed` (lib/holds.mjs).
 * That says nothing of the results: what stands against the release stands against it still.
 */
import { recordedIn } from './confirmations.mjs';
import { firstOf } from './facts.mjs';
import { counting, reworkSince } from './history.mjs';
import { releaseFacts, releaseRef } from './late.mjs';

/** Without git, only the first release is known to have the task. */
export const NOBODY = (_, { first = false } = {}) => ({ has: first ? 'yes' : 'unknown', missing: [] });

export function inProduction(facts, { enteredAt, enteredBy }) {
  const live = facts.filter((r) => r.to === 'live' && (r.at >= enteredAt || r.ref === enteredBy));
  const first = firstOf(live.filter((r) => r.listed !== false));
  return { first, newer: first ? live.filter((r) => r.at > first.at).sort((a, b) => (a.at < b.at || (a.at === b.at && a.ref < b.ref) ? -1 : 1)) : [] };
}

/** Whether a release lists the task among its items. */
export const lists = (steps, id) => steps[0]?.evidence.some((e) => e.kind === 'item' && e.ref === `item/${id}`) ?? false;
/** The ends of a task that reached production: what it did is there, or another task replaced it. */
const IN_PRODUCTION = ['delivered', 'replaced'];
/** Whether the state of a task has to do with what is live. */
export const isInRelease = (state) => state === 'in_release' || IN_PRODUCTION.includes(state);
/** The releases that the steps of a task name as the one with which it ended. */
export const deliveredBy = (steps) => new Set(steps.filter((s) => IN_PRODUCTION.includes(s.to)).map((s) => s.cause.ref));

/** Where a task stands that is in a release: `base` delivered it, or was the first one in production. */
function placeOf(steps, releases) {
  const kept = counting(steps);
  const last = kept.at(-1);
  const entered = kept.findLast((s) => s.to === 'in_release');
  if (!entered || !isInRelease(last.to)) return null;
  const { first, newer } = inProduction(releaseFacts(releases), { enteredAt: entered.at, enteredBy: entered.cause.ref });
  const line = first ? [first, ...newer] : [];
  const by = IN_PRODUCTION.includes(last.to) ? last.cause.ref : null;
  return { last, line, first, by, base: by ? line.find((r) => r.ref === by) : first, since: reworkSince(kept) };
}

const problemsOf = (releases, ref) => {
  const r = releases.find((x) => releaseRef(x.id) === ref);
  return (r?.problems ?? []).map((p) => ({ ...p, release: r.id }));
};

/** The release that the task stands on and the live ones after it, each with what it holds and what is wrong with it. */
function candidatesOf({ line, base, first, since }, releases, holds) {
  return line.slice(line.indexOf(base)).map((r) => ({ ...r, ...holds(r, { since, first: r === first }), problems: problemsOf(releases, r.ref) }));
}
const isGood = (r) => r.has === 'yes' && !r.problems.length;
const unread = (r) => [{ code: 'unread', release: r.id, test: null, environment: null, ref: r.ref, at: r.at }];

export function standsAgainst(steps, releases, holds = NOBODY) {
  const place = placeOf(steps, releases);
  if (!place) return [];
  const { base, first, last } = place;
  if (!base) return problemsOf(releases, last.cause.ref);
  const [own, ...later] = candidatesOf(place, releases, holds);
  if ([own, ...later].some(isGood)) return [];
  const top = later.findLast((r) => r.has !== 'no');
  if (top) return top.has === 'yes' ? top.problems : unread(top);
  if (own.problems.length || base === first) return own.problems;
  // It delivered the task, and one more change was merged since: it is no answer any more.
  return own.has === 'unknown' ? unread(own) : problemsOf(releases, first.ref);
}

export function asksForNewer(steps, releases, holds = NOBODY) {
  const place = placeOf(steps, releases);
  return place?.base && !isGood(candidatesOf(place, releases, holds)[0]) ? { at: place.base.at, since: place.since } : null;
}

export function missingFrom(steps, releases, holds, without = []) {
  const place = placeOf(steps, releases);
  if (!place?.base) return [];
  const known = candidatesOf(place, releases, holds);
  // Nothing is missing when a later release holds it all, also when a result stands against that one.
  if (known.some(isGood) || known.slice(1).some((r) => r.has === 'yes')) return [];
  // A release of another line misses everything, and says nothing about this task.
  const all = [...known, ...without.map((r) => ({ ...r, ...holds(r, { since: place.since }) }))].filter((r) => r.missing.length);
  const nearest = all.sort((a, b) => a.missing.length - b.missing.length || (a.at > b.at ? -1 : 1))[0];
  return (nearest?.missing ?? []).map((change) => ({ change, release: nearest.id }));
}

export function cannotTell(steps, releases, holds) {
  const place = placeOf(steps, releases);
  if (!place?.by || !place.base || place.base === place.first) return null;
  return holds(place.base, { since: place.since, then: true }).has === 'unknown' ? place.base.id : null;
}

export function storyOf(steps, releases, holds = NOBODY) {
  const place = placeOf(steps, releases);
  if (!place) return [];
  const { line, first, by, since, last } = place;
  const said = (r) => (r.ref === by ? recordedIn(last) : r === first ? null : holds(r, { since }).confirmed)?.meaning ?? null;
  return line.filter((r) => r === first || r.ref === by || holds(r, { since }).has === 'yes')
    .map((r) => ({ release: r.id, at: r.at, delivered: r.ref === by && last.to === 'delivered', confirmed: said(r), problems: problemsOf(releases, r.ref) }));
}

export function confirmedBy(steps, releases, holds) {
  const place = placeOf(steps, releases);
  return place?.base ? candidatesOf(place, releases, holds).find(isGood)?.confirmed ?? null : null;
}
