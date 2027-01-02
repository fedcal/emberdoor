/**
 * What to write for everything that one run of `reconcile` looks at. Node standard library only.
 *
 *   plan({ wanted, ledger, tenant, fileOf, readFacts, review, seams, actor, look, touched, now }) -> [{ kind, id, asked, ...standing }]
 *   recordedIds(ledger, kind)   every id the record holds something about
 *
 * `wanted` = { task: [id], release: [id] }. The releases that a task needs are judged as well, with
 * `asked: false`: what stands against them counts for the task only as far as the one rule says so
 * (lib/results.mjs), and what they are is for the ones who ask for them.
 */
import { isFinal } from './states.mjs';
import { caseTwin } from './ids.mjs';
import { settle } from './settle.mjs';
import { counting, reworkSince } from './history.mjs';
import { recordedIn } from './confirmations.mjs';
import { REVIEW_SAYS } from './review.mjs';
import { commitIn, holdsFor, mergesIn } from './holds.mjs';
import { releaseRef } from './late.mjs';
import { asksForNewer, cannotTell, confirmedBy, deliveredBy, isInRelease, lists, missingFrom, storyOf } from './production.mjs';
import { standing } from './results.mjs';
import { trialsOf } from './answers.mjs';
import { countsFor } from './order.mjs';

/** Everything the record holds something about: a result can be there before the first step. */
export const recordedIds = (ledger, kind) => [...new Set([...ledger.subjects[kind].keys(), ...ledger.results[kind].keys()])];

/** A key that is another one in other capitals: two folders on one system, one on another. */
function twinOf(ledger, kind, id) {
  const twin = caseTwin(id, recordedIds(ledger, kind));
  return twin ? { outcome: 'refused', reason: `${id} differs from ${twin} only by capital letters` } : null;
}

const stateOf = (steps) => counting(steps).at(-1)?.to ?? null;
const liveAt = (steps) => counting(steps).findLast((s) => s.to === 'live')?.at ?? null;
/** Later than any time: the place in the line of a release that is not live yet. */
const NOT_YET = '9';

/** The delivery files whose words count for a task: the one of today, and before it the one that its last step rests on. */
function filesFor(steps, { tenant, fileOf }) {
  const last = counting(steps).at(-1);
  const then = last && recordedIn(last) ? fileOf(last.actor.tenantFileCommit) : null;
  return [...(then?.status === 'ok' ? [then.tenant] : []), tenant];
}

/** Why the place of a task cannot be computed. What the results of its releases say is not one of these: that is for the one rule. */
function doubtIn(found, steps, given, holds, review) {
  const doubtful = found.find((r) => !r.trusted);
  if (doubtful) return { outcome: doubtful.outcome, reason: `release ${doubtful.id}: ${doubtful.reason}` };
  const lost = cannotTell(steps, given, holds);
  if (lost && review && steps.some(recordedIn)) return { outcome: 'could-not-measure', reason: REVIEW_SAYS[review] };
  return lost ? { outcome: 'could-not-measure', reason: `the record says that release ${lost} delivered it, and this clone cannot tell any more whether that release holds its changes` } : null;
}

const stopped = ({ outcome, reason }, steps) => ({ outcome, reason, added: [], steps, unconfirmed: [], canReconcile: null });
const nothing = (r, steps) => ({ ...stopped(r, steps), results: [], problems: [], facts: null, trusted: false });

/**
 * Facts that were read always go through `standing`, whatever the steps are worth: it records the results.
 * `trusted` says that the steps are what the platforms give, also when a result stands against the end.
 */
function judge({ ledger, tenant, fileOf, seams, actor }, kind, id, facts, { releases = [], holds, doubt = null } = {}) {
  const steps = ledger.subjects[kind].get(id) ?? [];
  const settled = doubt ? stopped(doubt, steps) : settle({ kind, id, tenant, fileOf, facts, steps, releases, holds, seams, actor });
  return { facts, trusted: settled.outcome === 'ok', ...standing({ kind, id, tenant, facts, kept: ledger.results[kind].get(id) ?? [], steps, releases, holds }, settled) };
}

/** The release with what people said of its trial. The answers come from the record, everything else from the platform. */
function withTrials(id, facts, { ledger, tenant, now }) {
  const { decisions, notCounted } = trialsOf(ledger.answers.get(id), { facts, tenant, now });
  return { facts: { ...facts, decisions: [...facts.decisions, ...decisions] }, notCounted };
}

/** The changes that a release has to hold: the ones that count now, and the ones that a recorded step says were merged. */
function counted(facts, steps, tenant) {
  const merged = new Set(steps.filter((s) => s.to === 'merged' && s.cause.kind === 'change').map((s) => s.cause.ref));
  return { ...facts, changes: facts.changes.filter((c) => countsFor(tenant, c) || merged.has(c.ref)) };
}

/** The releases, each read and judged once in a run, when it is first needed. */
function releasesOf(ctx) {
  const { ledger, readFacts } = ctx;
  const known = new Map();
  const stepsOf = (id) => known.get(id)?.steps ?? ledger.subjects.release.get(id) ?? [];
  return {
    known,
    stepsOf,
    /** The releases that went live after that moment, the oldest first: [{ id, at }]. */
    liveAfter: (at) => [...new Set([...ledger.subjects.release.keys(), ...known.keys()])].map((id) => ({ id, state: stateOf(stepsOf(id)), at: liveAt(stepsOf(id)) }))
      .filter((r) => r.state === 'live' && r.at > at).sort((a, b) => (a.at < b.at ? -1 : 1)).map((r) => ({ id: r.id, at: r.at })),
    get: async (id) => {
      if (!known.has(id)) {
        const read = twinOf(ledger, 'release', id) ?? await readFacts('release', id);
        const trials = read.outcome === 'ok' ? withTrials(id, read.facts, ctx) : { notCounted: [] };
        const r = trials.facts ? judge(ctx, 'release', id, trials.facts) : nothing(read, ledger.subjects.release.get(id) ?? []);
        known.set(id, { kind: 'release', id, ...r, notCounted: trials.notCounted });
      }
      return known.get(id);
    },
  };
}

/** The releases that are live after `at`, or may still be, in no order: [{ id, state, at }]. */
const standingAfter = (at, { ledger }, releases) => [...new Set([...ledger.subjects.release.keys(), ...releases.known.keys()])]
  .map((id) => ({ id, state: stateOf(releases.stepsOf(id)), at: liveAt(releases.stepsOf(id)) ?? NOT_YET }))
  .filter((r) => r.state && (r.state === 'live' || !isFinal('release', r.state)) && r.at > at);

/**
 * What will be asked of git: whether each later release holds what a task merged. For the task that is judged now from
 * its facts, for the ones that come after it from the record. With it one visit to git answers for all of them
 * (lib/contains.mjs). It decides nothing: a question that is not here is asked when it comes, and one that nobody
 * asks changes no answer.
 */
function questionsOf(ctx, releases, now) {
  const after = (at, ofTask) => standingAfter(at, ctx, releases).flatMap((r) => ofTask.map((merged) => ({ commit: commitIn(releases.stepsOf(r.id)), merged, ofTask })));
  const merged = now.facts.changes.filter((c) => c.merged).map((c) => c.merged);
  const recorded = ctx.wanted.task.filter((id) => id !== now.id).flatMap((id) => {
    const steps = counting(ctx.ledger.subjects.task.get(id) ?? []);
    const entered = steps.findLast((s) => s.to === 'in_release');
    return entered && isInRelease(steps.at(-1).to) ? after(entered.at, [...mergesIn(new Map([[id, steps]])).keys()]) : [];
  });
  return [...after(merged.map((m) => m.at).sort()[0] ?? NOT_YET, merged.map((m) => m.commit)), ...recorded];
}

/**
 * The live releases after `at` that hold the changes or may hold them, the oldest first, up to one that answers for
 * the task. `without` are the live ones that do not hold them all: nothing about them is asked of the platform.
 */
async function newerThan({ at, since }, ctx, releases, carriers, holds) {
  const after = standingAfter(at, ctx, releases).filter(({ id }) => !carriers.some((r) => r.id === id))
    .sort((a, b) => (a.at < b.at ? -1 : 1));
  const hasNot = (r) => holds(r, { since }).has === 'no';
  const without = after.filter((r) => r.state === 'live' && hasNot(r)).map((r) => ({ id: r.id, at: r.at }));
  const found = [];
  for (const { id } of after.filter((r) => !hasNot(r))) {
    const r = await releases.get(id);
    const live = liveAt(r.steps);
    if (!live || live <= at) continue;
    if (r.trusted && !r.problems.length && holds({ id, at: live }, { since }).has === 'yes') return { found: [...found.filter((x) => x.trusted), r], without };
    found.push(r);
  }
  return { found, without };
}

/** The releases that list the task, and the one that the record says delivered it. */
async function carriersOf(id, steps, { ledger }, releases) {
  const named = deliveredBy(steps);
  const concerns = (rid, s) => lists(s, id) || named.has(releaseRef(rid));
  for (const [rid, s] of ledger.subjects.release) if (concerns(rid, s)) await releases.get(rid);
  return [...releases.known.values()].filter((r) => concerns(r.id, r.steps));
}

/** Whose word a good answer rests on, and what to show of a release that cannot be judged. */
function wordsIn({ outcome, problems, steps }, given, holds) {
  const unread = problems.find((p) => p.code === 'unread');
  const against = (id) => given.some((r) => r.id === id && r.problems.length > 0);
  return {
    confirmed: outcome === 'ok' && !problems.length ? confirmedBy(steps, given, holds) : null,
    unproven: unread ? holds({ id: unread.release, at: unread.at }, { since: reworkSince(counting(steps)) }).why(against(unread.release)) : null,
  };
}

/** Nobody is asked for words that would not count. */
async function onlyIfTheyCount(result, ctx) {
  const review = result.unproven?.canConfirm ? await ctx.review() : null;
  return review ? { ...result, unproven: { ...result.unproven, blocked: review, canConfirm: null } } : result;
}

async function task(id, ctx, releases) {
  const steps = ctx.ledger.subjects.task.get(id) ?? [];
  const read = twinOf(ctx.ledger, 'task', id) ?? await ctx.readFacts('task', id);
  if (read.outcome !== 'ok') return { kind: 'task', id, ...nothing(read, steps) };
  const { look, touched, ledger } = ctx;
  const files = filesFor(steps, ctx);
  const said = steps.some(recordedIn) || files.some((t) => t.confirmations?.some((c) => c.task === id));
  const review = said ? await ctx.review() : null;
  const facts = counted(read.facts, steps, ctx.tenant);
  look.expect(() => questionsOf(ctx, releases, { id, facts }));
  const holds = holdsFor({ id, facts, files, look, touched, releases, merges: mergesIn(ledger.subjects.task), review });
  const judged = (found, without) => {
    const given = found.map((r) => ({ id: r.id, steps: r.steps, problems: r.problems, listed: lists(r.steps, id) }));
    const r = judge(ctx, 'task', id, read.facts, { doubt: doubtIn(found, steps, given, holds, review), releases: given, holds });
    return {
      kind: 'task', id, ...r, ...wordsIn(r, given, holds), production: storyOf(r.steps, given, holds),
      missing: missingFrom(r.steps, given, holds, without), asks: asksForNewer(r.steps, given, holds),
    };
  };
  const carriers = await carriersOf(id, steps, ctx, releases);
  const first = judged(carriers, []);
  if (!first.asks) return onlyIfTheyCount(first, ctx);
  const { found, without } = await newerThan(first.asks, ctx, releases, carriers, holds);
  return onlyIfTheyCount(found.length || without.length ? judged([...carriers, ...found], without) : first, ctx);
}

/** Settle the releases first, then the tasks they carry. */
export async function plan(ctx) {
  const { wanted } = ctx;
  const releases = releasesOf(ctx);
  for (const id of wanted.release) await releases.get(id);
  const tasks = [];
  for (const id of wanted.task) tasks.push(await task(id, ctx, releases));
  return [...[...releases.known.values()].map((r) => ({ ...r, asked: wanted.release.includes(r.id) })), ...tasks.map((t) => ({ ...t, asked: true }))];
}
