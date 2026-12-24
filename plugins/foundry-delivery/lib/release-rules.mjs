/**
 * The next state of a release, from the facts visible at one moment (docs/adr/0009, section 5).
 * Pure functions. Node standard library only.
 *
 *   nextRelease(state, release, ctx) -> null | { to, cause: [kind, fact], uses: [[kind, fact], ...] }
 *
 * ctx = { acceptance: [environment], production: environment|null, approvers, acceptedOn, held, enteredAt, cutAt, promotion }
 *   acceptance  the environments with that role, in order: the release has to pass in each
 *   approvers   whom the delivery file expects to approve, by role
 *   acceptedOn  the references of the acceptances that its last step to `accepted` rests on, since the cut
 *   enteredAt   when the release came into its present state: what happened in an environment before it
 *               belongs to an earlier attempt and does not count. What sends a release back must be
 *               strictly later, or two facts of the same second would send it back and forth for ever
 *   held        the results that a step since the cut already names as holding the release: [{ ref, at }]
 *   cutAt       when the release was last cut. The environments of acceptance may be used one after the
 *               other, so what happened in each of them counts from here
 *   promotion   (release, role) => { status, ref?, at? }: lib/seams.mjs
 *
 * A yes opens one step: the one of the environment it names, after everything it is about was there
 * (lib/decisions.mjs says whose word counts). A no closes from the cut to the deployment in production,
 * whenever it was given and whoever gave it, so every rule asks for it first: in the same second, it wins.
 */
import { opens } from './decisions.mjs';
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
    yes: (kind) => lastOf(r.decisions, (d) => here(d) && d.kind === kind && opens(d, environment, c.approvers)),
  };
}

/** A rejection since the cut, of any environment that this release has to pass, or of none in particular. */
function refused(r, c) {
  const mine = [...c.acceptance, c.production].filter(Boolean).map((e) => e.id);
  const no = lastOf(r.decisions, (d) => d.kind === 'rejected' && d.at >= c.cutAt && (!d.environment || mine.includes(d.environment)));
  return no ? step('rejected', ['decision', no]) : null;
}

/** The results of one kind in one environment, on the digests of this release. */
const resultsOf = (r, e, kind, since) => r.tests.filter((t) => t.kind === kind && t.environment === e.id && t.at >= since && sameDigests(t.digests, r.digests));

/** Since when every kind of test the environment names has been good there, on these digests; null while one is not. */
function testedSince(r, c, e) {
  const since = kindsIn(e).map((kind) => goodSince(resultsOf(r, e, kind, c.cutAt)));
  return since.length && since.every(Boolean) ? since.sort().at(-1) : null;
}

/**
 * The first and the last acceptance given in one environment since the tests it is about have been good
 * there. One that a recorded step rests on was judged with the file of that time, and is not asked again
 * when the file changes.
 */
function acceptedIn(r, c, e) {
  const from = testedSince(r, c, e);
  const counts = (d) => c.acceptedOn.includes(d.ref) || opens(d, e, c.approvers);
  const yes = from ? r.decisions.filter((d) => d.environment === e.id && d.kind === 'accepted' && d.at >= from && counts(d)) : [];
  return yes.length ? { first: firstOf(yes), last: lastOf(yes) } : null;
}

/**
 * Since when the release has been accepted everywhere, on tests that are still good; null while it is not.
 * A result that proves nothing takes away the acceptance that rested on the pass before it, and what was
 * approved after that acceptance: both have to be said again after a new pass. A red run ends the release.
 */
function acceptedSince(r, c) {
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

const RULES = {
  cut: (r, c) => {
    if (newer(r)) return step('superseded', ['release', newer(r)]);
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
    const until = minutesAfter(c.enteredAt, c.production?.observationMinutes ?? 0);
    // Each kind the environment names has to be good at the end of the time, not only the last to answer.
    const named = passes?.filter((t) => kindsIn(c.production).includes(t.kind));
    // It is deployed, so nobody has to accept it again: but the tests it was accepted on have to be good still.
    const good = c.acceptance.every((e) => testedSince(r, c, e));
    return good && named?.every((t) => t.at >= until) ? step('live', ...testsOf(named)) : null;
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
 * The named tests whose last run is no pass although one had passed before, on the digests of this release:
 * [{ code, environment, test, ref, at }]. They hold a release that is on its way; one that is live stays
 * live in the record, because it is, and this is how a person gets to know.
 *   red-after-pass       the last run failed
 *   unproven-after-pass  it could not be measured, ran no test, or skipped one
 */
export function problemsAfterPass(release, tenant, cutAt) {
  const places = tenant.environments.filter((e) => ['acceptance', 'production'].includes(e.role));
  return places.flatMap((e) => kindsIn(e).flatMap((kind) => {
    const all = resultsOf(release, e, kind, cutAt);
    const last = lastOf(all);
    if (!last || passed(last) || !all.some(passed)) return [];
    return [{ code: failed(last) ? 'red-after-pass' : 'unproven-after-pass', environment: e.id, test: kind, ref: last.ref, at: last.at }];
  }));
}

/**
 * A red run after the release entered acceptance. It ends the release with a step that names the run, and
 * does not only make it wait: a wait leaves nothing in the record, so once the platform deleted the run,
 * the pass before it would count again.
 */
function redIn(r, c) {
  const red = c.acceptance.flatMap((e) => kindsIn(e).map((kind) => lastOf(resultsOf(r, e, kind, c.cutAt)))).find(failed);
  return red ? step('rejected', ['test', red]) : null;
}

/** The states in which nothing of this release is in production yet, and all that lead to `live`. */
const BEFORE_PRODUCTION = ['cut', 'in_acceptance', 'accepted', 'awaiting_approval', 'approval_expired'];
export const ON_ITS_WAY = Object.freeze([...BEFORE_PRODUCTION, 'deploying', 'verifying']);

/**
 * The last result of a named kind, when it is no pass although one had passed before, holds the release
 * where it is, and is written as a step from the state to itself, once. For the same reason as in redIn:
 * seen and then deleted, it is a fact that the platform does not give, and not a pass. It is a result that
 * proves nothing, or a red one of acceptance once production is being changed, which rolls nothing back.
 */
function heldBy(state, r, c) {
  if (!ON_ITS_WAY.includes(state)) return null;
  const places = BEFORE_PRODUCTION.includes(state) ? c.acceptance : [...c.acceptance, c.production].filter(Boolean);
  const written = (t) => c.held.some((h) => h.ref === t.ref && h.at >= t.at);
  const holds = places.flatMap((e) => kindsIn(e).map((kind) => resultsOf(r, e, kind, c.cutAt))).filter((all) => all.some(passed)).map((all) => lastOf(all));
  const t = holds.find((x) => !passed(x) && !written(x));
  return t ? step(state, ['test', t]) : null;
}

export function nextRelease(state, release, ctx) {
  // The first step names the items, so the record can answer which release carries a task.
  if (state === null) return step('cut', ['release', release], ...release.items.map((key) => ['item', { ref: `item/${key}`, at: release.at }]));
  const no = BEFORE_PRODUCTION.includes(state) ? refused(release, ctx) ?? (state === 'cut' ? null : redIn(release, ctx)) : null;
  return no ?? RULES[state]?.(release, ctx) ?? heldBy(state, release, ctx);
}
