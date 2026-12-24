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
 *   promotion   (release, role) => { status, ref?, at? }: lib/seams.mjs
 */
import { firstOf, lastOf, outcomeOf, passed, sameDigests } from './facts.mjs';
import { utcSeconds } from './text.mjs';

const step = (to, cause, ...uses) => ({ to, cause, uses: [cause, ...uses].filter(([, f]) => f) });
const minutesAfter = (time, minutes) => utcSeconds(Date.parse(time) + minutes * 60_000);

/** What happened in one environment since `since`: by default, since the release came into its present state. */
function inside(r, c, environment, since = c.enteredAt) {
  const here = (x) => environment && x.environment === environment.id && x.at >= since;
  return {
    seen: lastOf(r.observations, here),
    deployed: lastOf(r.deployments, (d) => here(d) && !d.rollback && sameDigests(d.digests, r.digests)),
    undone: lastOf(r.deployments, (d) => here(d) && d.rollback),
    tests: outcomeOf(r.tests.filter((t) => here(t) && sameDigests(t.digests, r.digests))),
    decision: (...kinds) => lastOf(r.decisions, (d) => here(d) && kinds.includes(d.kind)),
  };
}

/** Where the platform enforces no acceptance, the record says that nobody was asked by a machine. */
const byHand = (r, c, e) => ((e.approval ?? 'manual') === 'manual' ? { ref: r.ref, at: c.enteredAt, enforcement: 'manual', environment: e.id } : null);

/** The word given in one acceptance environment, after the tests had passed there on these digests. */
function wordIn(r, c, e) {
  const here = r.tests.filter((t) => t.environment === e.id && t.at >= c.cutAt && passed(t) && sameDigests(t.digests, r.digests));
  return here.length ? inside(r, c, e, firstOf(here).at).decision('accepted', 'rejected') : null;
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

const RULES = {
  cut: (r, c) => {
    if (newer(r)) return step('superseded', ['release', newer(r)]);
    const each = c.acceptance.map((e) => inside(r, c, e));
    const broken = each.find((x) => x.deployed?.status === 'failed');
    if (broken) return step('rejected', ['deployment', broken.deployed]);
    const red = each.find((x) => x.tests.failure);
    if (red) return step('rejected', ['test', red.tests.failure]);
    const no = c.acceptance.map((e) => wordIn(r, c, e)).find((d) => d?.kind === 'rejected');
    if (no) return step('rejected', ['decision', no]);
    if (!each.length || !each.every((x) => x.seen && sameDigests(x.seen.digests, r.digests) && x.tests.pass)) return null;
    return step('in_acceptance', ...each.reverse().flatMap((x) => [['test', x.tests.pass], ['observation', x.seen]]));
  },
  in_acceptance: (r, c) => {
    if (newer(r)) return step('superseded', ['release', newer(r)]);
    const moved = lastOf(r.displaced, (x) => x.at > c.enteredAt);
    if (moved) return step('cut', ['release', moved]);
    const words = c.acceptance.map((e) => wordIn(r, c, e) ?? byHand(r, c, e));
    const no = words.find((d) => d?.kind === 'rejected');
    if (no) return step('rejected', ['decision', no]);
    if (!words.length || !words.every(Boolean)) return null;
    return step('accepted', ...words.reverse().map((d) => [d.kind ? 'decision' : 'release', d]));
  },
  accepted: (r, c) => droppedByPerson(r, c) ?? promoted(r, c),
  awaiting_approval: (r, c) => {
    const { decision, deployed } = inside(r, c, c.production);
    const d = decision('approved', 'rejected', 'expired');
    if (d) return step({ approved: 'deploying', rejected: 'rejected', expired: 'approval_expired' }[d.kind], ['decision', d]);
    if ((c.production?.approval ?? 'manual') === 'manual' && deployed) return step('deploying', ['deployment', { ...deployed, enforcement: 'manual' }]);
    return droppedByPerson(r, c);
  },
  approval_expired: (r, c) => {
    const asked = inside(r, c, c.production).decision('requested');
    return asked && asked.at > c.enteredAt ? promoted(r, c, ['decision', asked]) : droppedByPerson(r, c);
  },
  deploying: (r, c) => {
    const { seen, deployed } = inside(r, c, c.production);
    if (seen && sameDigests(seen.digests, r.digests)) return step('verifying', ['observation', seen]);
    if (deployed?.status === 'failed') return step('rolling_back', ['deployment', deployed]);
    return deployed?.status === 'succeeded' && seen && seen.at >= deployed.at ? step('rolling_back', ['observation', seen]) : null;
  },
  verifying: (r, c) => {
    const { failure, pass } = inside(r, c, c.production).tests;
    if (failure) return step('rolling_back', ['test', failure]);
    const until = minutesAfter(c.enteredAt, c.production?.observationMinutes ?? 0);
    return pass && pass.at >= until ? step('live', ['test', pass]) : null;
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

export function nextRelease(state, release, ctx) {
  // The first step names the items, so the record can answer which release carries a task.
  if (state === null) return step('cut', ['release', release], ...release.items.map((key) => ['item', { ref: `item/${key}`, at: release.at }]));
  return RULES[state]?.(release, ctx) ?? null;
}
