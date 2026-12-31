/**
 * The next state of a task, from the facts visible at one moment (docs/adr/0009, section 4).
 * Pure functions. Node standard library only.
 *
 *   nextTask(state, view, ctx) -> null | { to, cause: [kind, fact], uses: [[kind, fact], ...] }
 *
 * ctx = { required: [kind], development: [environment id], kinds, before, reworkSince, releases, delivers, enteredAt, enteredBy, receipt }
 *   required      the kinds of test a candidate needs, from the tenant file
 *   development   the environments with that role, in order: the task has to pass in each. None: it waits
 *   kinds         { environment id: [kind] }: the tests that each of them names. None named: any that passed
 *   before        the state a blocked task was in
 *   reworkSince   when a rejected release sent the task back; a change merged before it does not count
 *   releases      the steps of the releases that contain the task, as facts { id, to, at, ref, listed }
 *   delivers      (release, { since, first }) => falsy, or { confirmed }: it holds every merged change with nothing against
 *                 it, or the record already names it for this (lib/production.mjs). `confirmed` are the words of a person
 *                 where git cannot tell (lib/confirmations.mjs), or null
 *   enteredAt, enteredBy   when the present state began, and the reference of what caused it
 *   receipt       (candidate) => { status, ref?, at? }: lib/seams.mjs
 *   straight      nothing is deployed before the merge, so the checks of the change are enough (lib/order.mjs)
 *   rules, forge, group   who may approve an analysis (lib/analysis.mjs). `rules` null: the project asks for none
 */
import { BEFORE_MERGE } from './states.mjs';
import { evidenceFor, stateFor } from './confirmations.mjs';
import { firstOf, lastOf, outcomeOf, passed, sameDigests } from './facts.mjs';
import { inProduction } from './production.mjs';
import { analysisOf } from './analysis.mjs';

const READY = ['ready', 'in-progress', 'done', 'accepted'];
const step = (to, cause, ...uses) => ({ to, cause, uses: [cause, ...uses].filter(([, f]) => f) });

/** What the last commit of the task's change has behind it. */
function current(v, c) {
  const change = lastOf(v.changes, (x) => !(x.merged && c.reworkSince && x.merged.at <= c.reworkSince) && !(x.closed && !x.merged));
  const head = change && lastOf(change.heads);
  const base = change && lastOf(change.bases);
  const built = head && lastOf(v.candidates, (x) => x.commit === head.commit);
  // A candidate counts for the source tree the merge would give now, not only for its commit.
  const candidate = built && (!base || base.tree === built.tree || change.merged) ? built : null;
  return { change, head, base, candidate };
}

const resultOf = (v, kind, match) => lastOf(v.tests, (t) => t.kind === kind && match(t));

/** The last thing that failed for the last commit, or null: a red result, or a failed deployment. */
function failureOf(v, c, { head, candidate }) {
  if (!head) return null;
  // Each place on its own: a pass in one environment says nothing about a failure in another.
  const places = [null, ...c.development];
  const red = places.map((env) => outcomeOf(v.tests.filter((t) => t.commit === head.commit && (t.environment ?? null) === env)).failure).find(Boolean);
  if (red) return ['test', red];
  const deployed = candidate && c.development
    .map((env) => lastOf(v.deployments, (d) => d.environment === env && sameDigests(d.digests, candidate.digests))).find((d) => d?.status === 'failed');
  return deployed ? ['deployment', deployed] : null;
}

/** in_verification: the candidate, every required kind of test, and the receipt. */
function verified(v, c, now) {
  const { candidate } = now;
  if (!candidate) return null;
  const results = c.required.map((k) => resultOf(v, k, (t) => !t.environment && t.commit === candidate.commit && (!t.tree || t.tree === candidate.tree)));
  if (!results.length || !results.every(passed)) return null;
  const receipt = c.receipt(candidate);
  if (receipt.status !== 'pass') return null;
  return step(c.straight ? 'mergeable' : 'dev_queued', ['candidate', candidate], ...results.map((t) => ['test', t]), ['receipt', receipt.ref ? { ...receipt, at: receipt.at ?? candidate.at } : null]);
}

/** What each development environment gives through `read`, or null unless every one gives something. */
function inEach(c, read) {
  const found = c.development.map(read);
  return found.length && found.every(Boolean) ? found : null;
}

const laterOf = (a, b) => (b && b.at > a.at ? b.at : a.at);
const commitFact = (head, base) => ['commit', { ...head, at: laterOf(head, base), ref: `commit/${head.commit}` }];

/**
 * After the candidate went to development: a failure, or a new commit or source tree that leaves the
 * candidate behind, sends the task back. `forward` runs only while the candidate still counts.
 */
function whileCurrent(v, c, now, forward) {
  const failure = failureOf(v, c, now);
  if (failure) return step('in_development', failure);
  if (now.candidate) return forward(now.candidate);
  return now.head ? step('in_development', commitFact(now.head, now.base)) : null;
}

const asEvidence = (analysis) => ['analysis', { ref: analysis.ref, at: analysis.at, status: analysis.ready ? 'ready' : 'draft' }];
const planned = (v) => step('planned', ['item', lastOf(v.items)]);
/** Where a task is whose analysis is not approved: written, being written, or not begun. */
function inItsAnalysis(v, { latest, begun }) {
  if (latest) return step(latest.ready ? 'analysis_ready' : 'in_analysis', asEvidence(latest));
  return begun ? step('in_analysis', ['branch', begun]) : planned(v);
}

const RULES = {
  planned: (v, c) => {
    if (c.rules) {
      const { latest, begun } = analysisOf(v, c);
      return begun ? step('in_analysis', latest ? asEvidence(latest) : ['branch', begun]) : null;
    }
    const item = lastOf(v.items);
    return item?.assignee && READY.includes(item.state) ? step('assigned', ['item', item]) : null;
  },
  in_analysis: (v, c) => {
    if (!c.rules) return planned(v);
    const { latest } = analysisOf(v, c);
    return latest?.ready ? step('analysis_ready', asEvidence(latest)) : null;
  },
  analysis_ready: (v, c) => {
    if (!c.rules) return planned(v);
    const { latest, approved } = analysisOf(v, c);
    if (!latest?.ready) return latest ? step('in_analysis', asEvidence(latest)) : planned(v);
    const item = lastOf(v.items);
    if (!approved || !item?.assignee) return null;
    return step('assigned', ['approval', { ...approved, status: approved.answer, enforcement: 'stated' }], asEvidence(latest), ['item', item]);
  },
  assigned: (v, c) => {
    // Only until development began: from there on, what happens to the analysis is for people to look at.
    const analysis = c.rules ? analysisOf(v, c) : null;
    if (analysis && !analysis.approved) return inItsAnalysis(v, analysis);
    const branch = lastOf(v.branches, (b) => !b.analysis);
    return branch ? step('in_development', ['branch', branch]) : null;
  },
  in_development: (v, c, now) => (now.head && !failureOf(v, c, now) ? step('in_verification', ['change', now.change], commitFact(now.head)) : null),
  in_verification: (v, c, now) => {
    const failure = failureOf(v, c, now);
    return failure ? step('in_development', failure) : verified(v, c, now);
  },
  dev_queued: (v, c, now) => whileCurrent(v, c, now, (candidate) => {
    const seen = inEach(c, (env) => {
      const o = lastOf(v.observations, (x) => x.environment === env);
      return o && sameDigests(o.digests, candidate.digests) ? o : null;
    });
    return seen ? step('in_functional_test', ...seen.reverse().map((o) => ['observation', o])) : null;
  }),
  in_functional_test: (v, c, now) => whileCurrent(v, c, now, (candidate) => {
    const passes = inEach(c, (env) => outcomeOf(v.tests.filter((x) => x.environment === env && sameDigests(x.digests, candidate.digests)), c.kinds[env]).passes);
    return passes ? step('mergeable', ...passes.reverse().flat().map((t) => ['test', t]), ['candidate', candidate]) : null;
  }),
  mergeable: (v, c, now) => {
    const { change, head, base } = now;
    // Tests that ran again and failed: the merge does not make up for them, not even in the same second.
    const failure = failureOf(v, c, now);
    if (failure) return step('in_verification', failure);
    if (change?.merged) return step('merged', ['change', { ...change, at: change.merged.at, commit: change.merged.commit }]);
    // The checks of that commit stopped being good: a run that was made again, one that was cancelled or never started.
    if (now.candidate && c.receipt(now.candidate).status !== 'pass') return step('in_verification', ['candidate', now.candidate]);
    return now.candidate || !head ? null : step('in_verification', commitFact(head, base));
  },
  merged: (v, c) => {
    const r = lastOf(c.releases, (x) => x.listed !== false);
    return r && !['superseded', 'approval_expired', 'rolled_back', 'rejected'].includes(r.to) ? step('in_release', ['release', r]) : null;
  },
  in_release: (v, c) => {
    const { first, newer } = inProduction(c.releases, c);
    // Once a release is live with it, what becomes of another one that is not live sends the task nowhere.
    if (first) {
      for (const r of [first, ...newer]) {
        const answer = c.delivers(r, { since: c.reworkSince, first: r === first });
        if (answer) return step(stateFor(answer.confirmed), ['release', r], ...(answer.confirmed ? evidenceFor(r.ref, answer.confirmed) : []));
      }
      return null;
    }
    const r = lastOf(c.releases);
    if (r?.to === 'rejected') return step('in_development', ['release', r]);
    return ['superseded', 'approval_expired', 'rolled_back'].includes(r?.to) ? step('merged', ['release', r]) : null;
  },
};

export function nextTask(state, view, ctx) {
  const item = lastOf(view.items);
  if (state === null) return item ? step('planned', ['item', firstOf(view.items)]) : null;
  if (item && (BEFORE_MERGE.includes(state) || state === 'blocked')) {
    if (item.state === 'cancelled') return step('cancelled', ['item', item]);
    if (item.state === 'blocked') return state === 'blocked' ? null : step('blocked', ['item', item]);
    if (state === 'blocked') return step(ctx.before, ['item', item]);
  }
  return RULES[state]?.(view, ctx, current(view, ctx)) ?? null;
}
