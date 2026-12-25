/**
 * The next state of a release, from the facts visible at one moment (docs/adr/0009, section 5).
 * Pure functions. Node standard library only.
 *
 *   nextRelease(state, release, ctx) -> null | { to, cause: [kind, fact], uses: [[kind, fact], ...] }
 *
 * ctx = { acceptance: [environment], production: environment|null, enteredAt, cutAt, promotion }
 *   acceptance  the environments with that role, in order: the release has to pass in each
 *   enteredAt   when the release came into its present state: what happened in an environment before it
 *               belongs to an earlier attempt and does not count. What sends a release back must be
 *               strictly later, or two facts of the same second would send it back and forth for ever
 *   cutAt       when the release was last cut. The environments of acceptance may be used one after the
 *               other, so what happened in each of them counts from here
 *   oneEnvironment   publishing is production: it needs the approval of production, and the trial follows it
 *   promotion   (release, role) => { status, ref?, at? }: lib/seams.mjs
 *
 * A yes opens one step: the one of the environment it names, after everything it is about was there
 * (lib/decisions.mjs says whose word counts). A no closes from the cut to the deployment in production,
 * whenever it was given and whoever gave it, so every rule asks for it first: in the same second, it wins.
 */
import { mayTry, opens, sameAccount } from './decisions.mjs';
import { failed, firstOf, goodSince, lastOf, outcomeOf, passed, sameDigests } from './facts.mjs';
import { kindsIn } from './tenant.mjs';
import { utcSeconds } from './text.mjs';

const step = (to, cause, ...uses) => ({ to, cause, uses: [cause, ...uses].filter(([, f]) => f) });
const minutesAfter = (time, minutes) => utcSeconds(Date.parse(time) + minutes * 60_000);

/** What happened in one environment since `since`: by default, since the release came into its present state. */
function inside(r, c, environment, since = c.enteredAt) {
  const here = (x) => environment && x.environment === environment.id && x.at >= since;
  const named = kindsIn(environment);
  const tests = outcomeOf(r.tests.filter((t) => here(t) && sameDigests(t.digests, r.digests)), named);
  return {
    seen: lastOf(r.observations, here),
    deployed: lastOf(r.deployments, (d) => here(d) && !d.rollback && sameDigests(d.digests, r.digests)),
    undone: lastOf(r.deployments, (d) => here(d) && d.rollback),
    // An environment that names no test never counts as tested: nothing says what tested means there.
    tests: named.length ? tests : { ...tests, passes: null },
    decision: (kind) => lastOf(r.decisions, (d) => here(d) && d.kind === kind),
    yes: (kind) => lastOf(r.decisions, (d) => here(d) && d.kind === kind && opens(d, environment)),
  };
}

/** A rejection since the cut, of any environment that this release has to pass, or of none in particular. */
function refused(r, c) {
  const mine = [...c.acceptance, c.production].filter(Boolean).map((e) => e.id);
  const no = lastOf(r.decisions, (d) => d.kind === 'rejected' && d.at >= c.cutAt && (!d.environment || mine.includes(d.environment)));
  return no ? step('rejected', ['decision', no]) : null;
}

/** Whoever said yes in the app can take it back, also after the step that it opened: then nothing goes on from it. In the same second, it wins. */
const takenBack = (r, yes) => r.decisions.some((d) => d.kind === 'withdrawn' && d.environment === yes.environment && sameAccount(d.by, yes.by) && d.at >= yes.at);

/** The results of one kind in one environment, on the digests of this release. */
const resultsOf = (r, e, kind, since) => r.tests.filter((t) => t.kind === kind && t.environment === e.id && t.at >= since && sameDigests(t.digests, r.digests));

/** Since when every kind of test the environment names has been good there, on these digests; null while one is not. */
function testedSince(r, c, e) {
  const since = kindsIn(e).map((kind) => goodSince(resultsOf(r, e, kind, c.cutAt)));
  return since.length && since.every(Boolean) ? since.sort().at(-1) : null;
}

/**
 * The first and the last acceptance given in one environment since the tests it is about have been good
 * there. Whose word it is, is asked every time, with the delivery file of today: a recorded step was judged
 * with the file of its time and stays, but nothing goes on from it on the word of somebody whom the file no
 * longer names. A reference says nothing about who spoke: several words can share one.
 */
function acceptedIn(r, c, e) {
  const from = testedSince(r, c, e);
  const yes = from ? r.decisions.filter((d) => d.environment === e.id && d.kind === 'accepted' && d.at >= from && opens(d, e) && !takenBack(r, d)) : [];
  return yes.length ? { first: firstOf(yes), last: lastOf(yes) } : null;
}

/**
 * Since when the release has been accepted everywhere, on tests that are still good; null while it is not.
 * A result that proves nothing takes away the acceptance that rested on the pass before it, and what was
 * approved after that acceptance: both have to be said again after a new pass. A red run ends the release.
 */
function acceptedSince(r, c) {
  if (c.oneEnvironment) return c.cutAt;
  const words = c.acceptance.map((e) => acceptedIn(r, c, e));
  return words.length && words.every(Boolean) ? words.map((w) => w.first.at).sort().at(-1) : null;
}

const newer = (r) => lastOf(r.successors);
/** Once a person has accepted a release, only a person drops it for a newer one. */
const droppedByPerson = (r, c) => {
  const d = lastOf(r.decisions, (x) => x.kind === 'superseded' && x.by && x.at >= c.enteredAt);
  return d ? step('superseded', ['decision', d]) : null;
};

/** accepted and approval_expired go on only when the promotion rule says so. */
function promoted(r, c, asked = null) {
  const p = c.promotion(r, 'production');
  if (p.status !== 'pass') return null;
  const rule = ['promotion', { ref: p.ref ?? r.ref, at: p.at ?? c.enteredAt, status: 'pass' }];
  return asked ? step('awaiting_approval', asked, rule) : step('awaiting_approval', rule);
}

const testsOf = (list) => list.map((t) => ['test', t]);

/**
 * How the trial went in the only environment, since the release is there. A no of anybody keeps it from the end; the
 * no of somebody who is listed takes the version back.
 */
function triedLive(r, c) {
  const said = (kind, since) => r.decisions.filter((d) => d.kind === kind && d.environment === c.production?.id && d.at >= since);
  const listed = (d) => mayTry(d.by, c.production);
  const no = said('rejected', c.cutAt);
  return { stopped: no.length > 0, no: lastOf(no, listed), yes: lastOf(said('accepted', c.enteredAt), (d) => listed(d) && !takenBack(r, d)) };
}

const RULES = {
  cut: (r, c) => {
    if (newer(r)) return step('superseded', ['release', newer(r)]);
    if (c.oneEnvironment) return promoted(r, c);
    const each = c.acceptance.map((e) => inside(r, c, e));
    const broken = each.find((x) => x.deployed?.status === 'failed');
    if (broken) return step('rejected', ['deployment', broken.deployed]);
    const red = each.find((x) => x.tests.failure);
    if (red) return step('rejected', ['test', red.tests.failure]);
    if (!each.length || !each.every((x) => x.seen && sameDigests(x.seen.digests, r.digests) && x.tests.passes)) return null;
    return step('in_acceptance', ...each.reverse().flatMap((x) => [...testsOf(x.tests.passes), ['observation', x.seen]]));
  },
  in_acceptance: (r, c) => {
    if (newer(r)) return step('superseded', ['release', newer(r)]);
    const moved = lastOf(r.displaced, (x) => x.at > c.enteredAt);
    if (moved) return step('cut', ['release', moved]);
    const words = c.acceptance.map((e) => acceptedIn(r, c, e));
    return words.length && words.every(Boolean) ? step('accepted', ...words.reverse().map((w) => ['decision', w.last])) : null;
  },
  accepted: (r, c) => droppedByPerson(r, c) ?? (acceptedSince(r, c) ? promoted(r, c) : null),
  awaiting_approval: (r, c) => {
    const { decision, yes, deployed } = inside(r, c, c.production);
    if (decision('expired')) return step('approval_expired', ['decision', decision('expired')]);
    const since = acceptedSince(r, c);
    const counts = (x) => since && x?.at >= since;
    if (counts(yes('approved'))) return step('deploying', ['decision', yes('approved')]);
    // Nothing holds production: a person deploys, and it is recorded as done by hand.
    if ((c.production?.approval ?? 'manual') === 'manual' && counts(deployed)) return step('deploying', ['deployment', { ...deployed, enforcement: 'manual' }]);
    return droppedByPerson(r, c);
  },
  approval_expired: (r, c) => {
    const asked = inside(r, c, c.production).decision('requested');
    return asked && asked.at > c.enteredAt && acceptedSince(r, c) ? promoted(r, c, ['decision', asked]) : droppedByPerson(r, c);
  },
  deploying: (r, c) => {
    const { seen, deployed } = inside(r, c, c.production);
    if (seen && sameDigests(seen.digests, r.digests)) return step('verifying', ['observation', seen]);
    if (deployed?.status === 'failed') return step('rolling_back', ['deployment', deployed]);
    return deployed?.status === 'succeeded' && seen && seen.at >= deployed.at ? step('rolling_back', ['observation', seen]) : null;
  },
  verifying: (r, c) => {
    const { failure, passes } = inside(r, c, c.production).tests;
    if (failure) return step('rolling_back', ['test', failure]);
    const trial = c.oneEnvironment ? triedLive(r, c) : null;
    if (trial?.no) return step('rolling_back', ['decision', trial.no]);
    const until = minutesAfter(c.enteredAt, c.production?.observationMinutes ?? 0);
    // Each kind the environment names has to be good at the end of the time, not only the last to answer.
    const named = passes?.filter((t) => kindsIn(c.production).includes(t.kind));
    // It is deployed, so nobody has to accept it again: but the tests it was accepted on have to be good still.
    const good = c.acceptance.every((e) => testedSince(r, c, e));
    if (!good || !named?.every((t) => t.at >= until)) return null;
    if (!trial) return step('live', ...testsOf(named));
    return trial.yes && !trial.stopped ? step('live', ['decision', trial.yes], ...testsOf(named)) : null;
  },
  rolling_back: (r, c) => {
    const { seen, undone } = inside(r, c, c.production);
    if (seen && sameDigests(seen.digests, r.previous)) return step('rolled_back', ['observation', seen]);
    return undone?.status === 'failed' ? step('rollback_failed', ['deployment', undone]) : null;
  },
  rollback_failed: (r, c) => {
    const { seen, decision } = inside(r, c, c.production);
    const d = decision('resumed');
    return d?.by && seen && sameDigests(seen.digests, r.previous) ? step('rolled_back', ['observation', seen], ['decision', d]) : null;
  },
};

/**
 * A red run after the release entered acceptance. It ends the release with a step that names the run: a
 * new pass does not bring it back. What else a result means for the release is lib/results.mjs.
 */
function redIn(r, c) {
  const red = c.acceptance.flatMap((e) => kindsIn(e).map((kind) => lastOf(resultsOf(r, e, kind, c.cutAt)))).find(failed);
  return red ? step('rejected', ['test', red]) : null;
}

/** The states in which nothing of this release is in production yet. */
const BEFORE_PRODUCTION = ['cut', 'in_acceptance', 'accepted', 'awaiting_approval', 'approval_expired'];

export function nextRelease(state, release, ctx) {
  // The first step names the items, so the record can answer which release carries a task.
  if (state === null) return step('cut', ['release', release], ...release.items.map((key) => ['item', { ref: `item/${key}`, at: release.at }]));
  const no = BEFORE_PRODUCTION.includes(state) ? refused(release, ctx) ?? (state === 'cut' ? null : redIn(release, ctx)) : null;
  return no ?? RULES[state]?.(release, ctx) ?? null;
}
