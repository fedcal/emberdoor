/**
 * What to write for everything that one run of `reconcile` looks at. Node standard library only.
 *
 *   plan({ wanted, ledger, tenant, fileOf, readFacts, seams, actor, contains }) -> [{ kind, id, asked, ...standing }]
 *   recordedIds(ledger, kind)   every id the record holds something about
 *
 * `wanted` = { task: [id], release: [id] }. The releases that a task needs are judged as well, with
 * `asked: false`: what stands against them counts for the task only as far as the one rule says so
 * (lib/results.mjs), and what they are is for the ones who ask for them.
 */
import { isFinal } from './states.mjs';
import { caseTwin } from './ids.mjs';
import { settle } from './settle.mjs';
import { counting } from './history.mjs';
import { releaseRef } from './late.mjs';
import { asksForNewer, cannotTell, deliveredBy, lists, missingFrom, storyOf } from './production.mjs';
import { standing } from './results.mjs';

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

/**
 * Whether a release has every merged change of a task, and which ones it has not (lib/production.mjs says what
 * `since`, `first` and `then` are). Git is asked, with the commit of the first step of the release. Only the first
 * release is believed when the platform lists the task in it, for what was merged before it was live.
 */
function holdsIn(contains, stepsOf, facts) {
  return (release, { since = null, first = false, then = false }) => {
    const commit = stepsOf(release.id)[0]?.evidence.find((e) => e.kind === 'release')?.commit;
    const merged = facts.changes.filter((c) => c.merged && !(since && c.merged.at <= since) && !(then && c.merged.at > release.at));
    const ofTask = merged.map((c) => c.merged.commit);
    const inTime = (c) => (c.merged.at <= release.at ? 'yes' : 'no');
    const answers = merged.map((c) => ({ ref: c.ref, has: first ? inTime(c) : contains(commit, c.merged.commit, ofTask) }));
    const all = (first || answers.length > 0) && answers.every((a) => a.has === 'yes');
    return { has: answers.some((a) => a.has === 'no') ? 'no' : all ? 'yes' : 'unknown', missing: answers.filter((a) => a.has !== 'yes').map((a) => a.ref) };
  };
}

/** Why the place of a task cannot be computed. What the results of its releases say is not one of these: that is for the one rule. */
function doubtIn(found, steps, given, holds) {
  const doubtful = found.find((r) => !r.trusted);
  if (doubtful) return { outcome: doubtful.outcome, reason: `release ${doubtful.id}: ${doubtful.reason}` };
  const lost = cannotTell(steps, given, holds);
  return lost ? { outcome: 'could-not-measure', reason: `release ${lost} delivered it, and this clone cannot tell any more whether that release holds its changes: it needs the whole history, with the commit of the release` } : null;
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

/** The releases, each read and judged once in a run, when it is first needed. */
function releasesOf(ctx) {
  const { ledger, readFacts } = ctx;
  const known = new Map();
  return {
    known,
    stepsOf: (id) => known.get(id)?.steps ?? ledger.subjects.release.get(id) ?? [],
    get: async (id) => {
      if (!known.has(id)) {
        const read = twinOf(ledger, 'release', id) ?? await readFacts('release', id);
        const r = read.outcome === 'ok' ? judge(ctx, 'release', id, read.facts) : nothing(read, ledger.subjects.release.get(id) ?? []);
        known.set(id, { kind: 'release', id, ...r });
      }
      return known.get(id);
    },
  };
}

/**
 * The live releases after `at` that hold the changes or may hold them, the oldest first, up to one that answers for
 * the task. `without` are the live ones that do not hold them all: nothing about them is asked of the platform.
 */
async function newerThan({ at, since }, { ledger }, releases, carriers, holds) {
  const ids = new Set([...ledger.subjects.release.keys(), ...releases.known.keys()]);
  const after = [...ids].filter((id) => !carriers.some((r) => r.id === id))
    .map((id) => ({ id, state: stateOf(releases.stepsOf(id)), at: liveAt(releases.stepsOf(id)) ?? NOT_YET }))
    .filter((r) => r.state && (r.state === 'live' || !isFinal('release', r.state)) && r.at > at)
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

async function task(id, ctx, releases) {
  const steps = ctx.ledger.subjects.task.get(id) ?? [];
  const read = twinOf(ctx.ledger, 'task', id) ?? await ctx.readFacts('task', id);
  if (read.outcome !== 'ok') return { kind: 'task', id, ...nothing(read, steps) };
  const holds = holdsIn(ctx.contains, releases.stepsOf, read.facts);
  const judged = (found, without) => {
    const given = found.map((r) => ({ id: r.id, steps: r.steps, problems: r.problems, listed: lists(r.steps, id) }));
    const r = judge(ctx, 'task', id, read.facts, { doubt: doubtIn(found, steps, given, holds), releases: given, holds });
    return { kind: 'task', id, ...r, production: storyOf(r.steps, given, holds), missing: missingFrom(r.steps, given, holds, without), asks: asksForNewer(r.steps, given, holds) };
  };
  const carriers = await carriersOf(id, steps, ctx, releases);
  const first = judged(carriers, []);
  if (!first.asks) return first;
  const { found, without } = await newerThan(first.asks, ctx, releases, carriers, holds);
  return found.length || without.length ? judged([...carriers, ...found], without) : first;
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
