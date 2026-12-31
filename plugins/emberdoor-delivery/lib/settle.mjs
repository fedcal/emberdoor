/**
 * What to write for one task or release, given what the record holds and what the platforms say.
 * Pure functions. Node standard library only.
 *
 *   settle({ kind, id, tenant, actor, fileOf, facts, steps, releases, holds, seams, observed }) ->
 *     { outcome: 'ok' | 'refused' | 'could-not-measure', reason, added, steps, unconfirmed, canReconcile }
 *
 * `tenant` is the delivery file of today and `actor.tenantFileCommit` its commit; `fileOf(commit)` is the
 * file of an older one (lib/past-files.mjs). `releases` are the ones that carry a task, with their steps.
 *
 * The record is not believed: anyone who may write to the branch can add a well-formed step. The whole
 * history is computed again from the facts, each step with the delivery file it names, and nothing is
 * added unless every recorded step is given again, with all it says.
 *   refused             the facts are there and say something else
 *   could-not-measure   the platform no longer has, or never had, a fact a recorded step names, or the
 *                       delivery file of a step cannot be read. No word of a person makes up for either
 *
 * One case needs nobody: a check that the platform shows late can say a beginning before steps that are recorded, and then those
 * that rest on the checks are not given again. Where nothing they name is gone or says something else, a `reconciled` step takes
 * the task back to `in_verification`, dated when it was seen (`observed`), and the state is computed from there. Nothing is removed. It is
 * written by itself only when it takes something away, or when the state that was recorded is reached again from there. So a
 * record that says less than the platforms do is not raised by itself: that stays refused.
 *
 * A fact that arrives after later steps were recorded makes the record wrong without anybody's fault.
 * Then `canReconcile` says what a person can ask for in the delivery file: which facts are late, and up to
 * which step. Asked so, one step `reconciled` names them and starts again from the last step that all the
 * facts still give, and the state is computed from there. So a request chooses no state, and it covers
 * nothing else: without the late facts, the whole record has to be given again, now and at every later run.
 */
import { advance, bytesOf, confirms, evidenceOf, hashOf, linkTo, sameContent } from './advance.mjs';
import { AUTHOR } from './authors.mjs';
import { AUTOMATIC, RECONCILED, counting, isAutomatic, isHeld, isReconciled, keptBy } from './history.mjs';
import { lastOf } from './facts.mjs';
import { datedIn, lateEvidence, releaseFacts, requestIn, without } from './late.mjs';
import { REPLACED_BY } from './confirmations.mjs';
import { NOBODY, deliveredBy } from './production.mjs';

/** A step rests on the answer of a rule, and the rule has just said that it cannot tell: nobody contradicts the step. */
const ASKED = { promotion: 'promotion', receipt: 'receipt' };
const unknownFor = (step, given, unknown) => unknown.findLast((u) => (!given || u.at === step.at) && [step.cause, ...step.evidence].some((e) => ASKED[e.kind] === u.kind)) ?? null;
/** The same rules, with a note of every time one of them could not tell. */
function noting(seams, unknown) {
  if (!seams) return seams;
  const note = (kind) => (...args) => { const a = seams[kind](...args); if (a.status === 'could-not-measure') unknown.push({ kind, reason: a.reason, at: args.at(-1)?.at }); return a; };
  return { ...seams, promotion: note('promotion'), receipt: note('receipt') };
}

/** With more facts than this, nobody looks for the late one: the search computes the history once for each. */
const MAX_CANDIDATES = 300;

/** Every reference in the facts, and every commit as commit/<id>. */
function referencesIn(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  if (typeof value.ref === 'string') found.add(value.ref);
  if (typeof value.commit === 'string') found.add(`commit/${value.commit}`);
  for (const v of Object.values(value)) referencesIn(v, found);
  return found;
}

/** What is never gone from a platform: what Emberdoor says, what a person said, the record itself, and the items a release lists. */
const neverGone = (kind) => ['receipt', 'promotion', 'skipped', AUTHOR, REPLACED_BY, RECONCILED, ...(kind === 'release' ? ['item'] : [])];

/** The facts a step names and the platform does not give. */
const goneFrom = ({ kind }, step, known) => [...new Set([step.cause, ...step.evidence]
  .filter((e) => !neverGone(kind).includes(e.kind) && !known.has(e.ref)).map((e) => e.ref))];

const LISTS = { decision: 'decisions', test: 'tests', deployment: 'deployments', observation: 'observations', candidate: 'candidates' };
/** Whether a step says something of a fact that is still there, and the fact does not. */
function contradicted({ facts }, step) {
  return step.evidence.some(({ at, ...e }) => {
    const there = (facts[LISTS[e.kind]] ?? []).filter((f) => f.ref === e.ref);
    // A deployment by hand is marked by the rule, not by the platform.
    const byHand = e.kind === 'deployment' && e.enforcement === 'manual' ? { enforcement: 'manual' } : {};
    return there.length > 0 && !there.some((f) => sameContent(evidenceOf([e.kind, { ...f, ...byHand }]), e));
  });
}

/** The platforms give this very move, in the same second, and for something else: then nothing is gone. */
const givenOtherwise = (given, step) => Boolean(given) && given.from === step.from && given.to === step.to && given.at === step.at;

/** The delivery file of every recorded step, or the first step whose file cannot judge it. */
function filesOf({ steps, fileOf }) {
  const files = steps.map((s) => (s.actor.tenantFileCommit ? fileOf(s.actor.tenantFileCommit) : { status: 'could-not-measure', reason: 'it names no commit' }));
  const bad = files.findIndex((f) => f.status !== 'ok');
  if (bad >= 0) return { stop: { outcome: 'could-not-measure', step: steps[bad], reason: `the delivery file of step ${steps[bad].seq} of the record cannot be read: ${files[bad].reason}` } };
  const back = files.findIndex((f, i) => i > 0 && f.place > files[i - 1].place);
  if (back >= 0) return { stop: { outcome: 'refused', step: steps[back], reason: `step ${steps[back].seq} of the record names an older delivery file than the step before it` } };
  return { files: files.map((f) => f.tenant) };
}

/** A step that is not computed from the ones before it. */
const standsAlone = (s) => isReconciled(s) || isHeld(s);

/** Runs of neighbours that share a file; some steps stand alone. [{ start, end }], end not included. */
function stretches(steps, files) {
  return steps.reduce((out, s, i) => {
    const last = out.at(-1);
    const joins = last && !standsAlone(s) && !standsAlone(steps[i - 1]) && files[i] === files[i - 1];
    return joins ? [...out.slice(0, -1), { ...last, end: i + 1 }] : [...out, { start: i, end: i + 1 }];
  }, []);
}

/**
 * Which release may deliver a task: one that holds every merged change of it, with nothing against it. A result or
 * one more change can come later, so a recorded step goes on naming the release that did it. That it was live, and
 * held what was merged by then, is asked again. The words of a person count as the file of that step has them. Gives
 * null, or { confirmed } with the words that it rests on.
 */
function deliversFor({ releases, holds = NOBODY }, recorded, tenant) {
  const said = recorded.findLast((s) => deliveredBy([s]).size)?.cause.ref;
  const isOut = said ? (r) => r.ref !== said : (r) => releases.find((x) => x.id === r.id)?.problems?.length > 0;
  return (r, how) => {
    if (isOut(r)) return null;
    const { has, confirmed = null } = holds(r, { ...how, then: Boolean(said), by: [tenant] });
    return has === 'yes' ? { confirmed } : null;
  };
}

/** `recorded` are the steps that the record holds at these places, when it does. */
const compute = (input, sources, tenant, steps, limit, recorded = []) => advance({
  ...input, tenant, facts: sources.facts, releases: releaseFacts(sources.releases), delivers: deliversFor(input, recorded, tenant), steps, limit,
});

/** What the facts give at the places from `start` to `end`. The old form of a hold says only that a result was there: lib/results.mjs asks whether it is. */
function giveStretch(input, sources, tenant, steps, { start, end }) {
  return isHeld(steps[start]) ? [steps[start]] : compute(input, sources, tenant, steps.slice(0, start), end - start, steps.slice(start, end));
}

/** The last step that counts and that the facts still give, with the late ones among them; null when none is. */
function lastGiven(input, sources, steps, files) {
  const counted = counting(steps);
  const own = counted.map((s) => files[steps.indexOf(s)]);
  let n = 0;
  for (const { start, end } of stretches(counted, own)) {
    const given = giveStretch(input, sources, own[start], counted, { start, end });
    const wrong = counted.slice(start, end).findIndex((s, i) => !confirms(given[i], s));
    n = wrong < 0 ? end : start + wrong;
    if (wrong >= 0) break;
  }
  return counted[n - 1] ?? null;
}

/** The step that a request asks for, on top of `steps`; null when a fact it names is not there, or nothing is left to keep. */
function reconciledStep(input, sources, steps, files, request) {
  const late = lateEvidence(sources, request.late);
  const kept = late && lastGiven(input, sources, steps, files);
  if (!kept) return null;
  return {
    ...linkTo(input, steps.at(-1)), to: kept.to,
    ...(input.kind === 'task' ? { assignment: kept.assignment ?? 0 } : {}),
    at: [kept.at, ...request.late.map((l) => l.at)].sort().at(-1),
    cause: { kind: RECONCILED, ref: request.late[0].ref },
    evidence: [...late, { kind: RECONCILED, ref: `step/${kept.seq}`, status: 'stated', account: request.by }],
  };
}

/** What the facts give at the place of every recorded step, each with the file and the requests it had. `pending` arrived last. */
function givenAgain(input, files, pending = []) {
  const { steps } = input;
  const requests = steps.map((s, i) => (isReconciled(s) && !isAutomatic(s) && i > 0 ? requestIn(files[i], input, hashOf(bytesOf(steps[i - 1]))) : null));
  let given = [];
  for (const { start, end } of stretches(steps, files)) {
    // Before a late fact was asked for, the record knew nothing of it.
    const sources = without(input.sources, [...requests.slice(start + 1).flatMap((r) => r?.late ?? []), ...pending]);
    const made = isAutomatic(steps[start]) ? [steps[start]] : isReconciled(steps[start])
      ? [requests[start] && reconciledStep(input, sources, steps.slice(0, start), files.slice(0, start), requests[start])]
      : giveStretch(input, sources, files[start], steps, { start, end });
    given = [...given, ...Array.from({ length: end - start }, (_, i) => made[i] ?? null)];
  }
  // The steps that an automatic one left behind no longer count, and cannot be given again.
  const behind = steps.filter(isAutomatic).flatMap((a) => steps.filter((s) => s.seq > keptBy(a) && s.seq < a.seq));
  return { given: given.map((g, i) => (behind.includes(steps[i]) ? steps[i] : g)), unasked: steps.filter((s, i) => isReconciled(s) && !isAutomatic(s) && !requests[i]) };
}

/** What is wrong with the first of the steps that are not given again. */
function reasonFor(input, { given, unasked }, step) {
  const { steps } = input;
  if (unasked.length) return { outcome: 'refused', reason: `step ${unasked[0].seq} of the record computes the state again, and its delivery file holds no request for it` };
  const refs = goneFrom(input, step, referencesIn([input.facts, releaseFacts(input.releases)]));
  if (refs.length && !givenOtherwise(given[steps.indexOf(step)], step) && !contradicted(input, step)) {
    return { outcome: 'could-not-measure', reason: `step ${step.seq} of the record names ${refs[0]}, which the platform does not give` };
  }
  const unknown = refs.length ? null : unknownFor(step, given[steps.indexOf(step)], input.unknown);
  if (unknown) return { outcome: 'could-not-measure', unread: unknown.reason, reason: `step ${step.seq} of the record rests on the ${unknown.kind} rule, and that cannot be asked again now: ${unknown.reason}` };
  const mine = steps.at(-1).to;
  const theirs = compute(input, input.sources, input.tenant, []).at(-1)?.to ?? 'no state';
  return { outcome: 'refused', reason: mine === theirs ? `step ${step.seq} of the record says something that the platforms do not` : `the record says ${mine}, and the platforms give ${theirs}: they do not say what step ${step.seq} says` };
}

/** The fewest facts without which the whole record is given again: first any single one, then several. */
function findLate(input, files) {
  const { steps, sources } = input;
  const end = steps.map((s) => s.at).sort().at(-1);
  const named = new Set(steps.flatMap((s) => s.evidence).map((e) => e.ref));
  const all = [...new Map(datedIn(sources).filter((f) => f.at <= end).map(({ ref, at }) => [`${ref} ${at}`, { ref, at }])).values()];
  if (all.length > MAX_CANDIDATES) return null;
  const holds = (late) => givenAgain(input, files, late).given.every((g, i) => confirms(g, steps[i]));
  // Most often it is one that no recorded step names, so those are asked first.
  const fresh = all.filter((l) => !named.has(l.ref));
  const one = [...fresh, ...all.filter((l) => named.has(l.ref))].find((l) => holds([l]));
  if (one) return [one];
  if (!holds(fresh)) return null;
  return fresh.reduce((late, l) => { const less = late.filter((x) => x !== l); return holds(less) ? less : late; }, fresh);
}

/** What a person can ask for, as the delivery file wants it, and what would be kept. */
function proposal(input, files) {
  const late = findLate(input, files);
  const kept = late && lastGiven(input, input.sources, input.steps, files);
  return kept ? { late, upTo: hashOf(bytesOf(input.steps.at(-1))), keeps: { seq: kept.seq, state: kept.to } } : null;
}

/** The step that the delivery file of today asks for, when the record is true without the facts it names. */
function asked(input, files) {
  const last = input.steps.at(-1);
  const request = last && requestIn(input.tenant, input, hashOf(bytesOf(last)));
  if (!request || !givenAgain(input, files, request.late).given.every((g, i) => confirms(g, input.steps[i]))) return null;
  return reconciledStep(input, input.sources, input.steps, files, request);
}

/** The states between which only the checks of a commit, and where its candidate runs, move a task. */
const OF_CHECKS = ['in_development', 'in_verification', 'dev_queued', 'in_functional_test', 'mergeable'];

/**
 * The step that takes a task back when `first`, the first step that is not given again, moved it because of its checks. Null when
 * something that step names is gone or says something else: then it is no late check, and a person has to look.
 */
function loweringStep(input, first) {
  const { steps, observed, facts } = input;
  if (input.kind !== 'task' || !observed || !OF_CHECKS.includes(first.from) || !OF_CHECKS.includes(first.to)) return null;
  if (goneFrom(input, first, referencesIn([facts])).some((ref) => !ref.startsWith('unsettled/'))) return null;
  if (contradicted(input, { ...first, evidence: first.evidence.filter((e) => e.kind === 'test') })) return null;
  const kept = counting(steps.slice(0, steps.indexOf(first))).findLast((s) => s.to === 'in_verification' || s.to === 'in_development');
  const tested = first.evidence.find((e) => e.kind === 'candidate');
  if (!kept || !tested) return null;
  const of = (list) => list.filter((f) => f.commit === tested.commit);
  const late = lastOf(of(facts.tests), (t) => t.status === 'fail') ?? lastOf(of(facts.candidates));
  const fact = late ? { kind: late.kind ? 'test' : 'candidate', ref: late.ref, at: late.at } : { kind: 'candidate', ref: tested.ref, at: first.at };
  return {
    ...linkTo(input, steps.at(-1)), to: kept.to, assignment: kept.assignment ?? 0, at: [observed, steps.at(-1).at].sort().at(-1),
    cause: { kind: RECONCILED, ref: fact.ref }, evidence: [fact, { kind: RECONCILED, ref: `step/${kept.seq}`, status: AUTOMATIC }],
  };
}

/** The whole answer with that step, or null where it would only raise what is recorded. */
function takenBack(input, first, go) {
  const lower = loweringStep(input, first);
  if (!lower) return null;
  const out = go([lower]);
  const [was, is] = [counting(input.steps).at(-1).to, counting(out.steps).at(-1).to];
  // The state that was recorded is reached again on the way, or the new one is behind it.
  const isBehind = OF_CHECKS.includes(is) && OF_CHECKS.indexOf(is) < OF_CHECKS.indexOf(was);
  return was === is || isBehind || out.added.some((s) => s.to === was && !isAutomatic(s)) ? out : null;
}

export function settle(given) {
  const releases = given.releases ?? [];
  const unknown = [];
  const input = { ...given, seams: noting(given.seams, unknown), unknown, releases, sources: { facts: given.facts, releases } };
  const recorded = input.steps;
  const stop = ({ outcome, reason, unread = null }, doubted, canReconcile = null) => ({ outcome, reason, unread, added: [], steps: recorded, unconfirmed: doubted.map((s) => s.seq), canReconcile });
  const go = (first) => {
    const added = [...first, ...compute(input, input.sources, input.tenant, [...recorded, ...first])];
    return { outcome: 'ok', reason: null, added, steps: [...recorded, ...added], unconfirmed: [], canReconcile: null };
  };
  const { files, stop: unread } = filesOf(input);
  if (unread) return stop(unread, [unread.step]);
  const again = givenAgain(input, files);
  const doubted = recorded.filter((s, i) => !confirms(again.given[i], s));
  if (!doubted.length) return go([]);
  const step = asked(input, files);
  if (step) return go([step]);
  const back = takenBack(input, doubted[0], go);
  if (back) return back;
  const wrong = reasonFor(input, again, doubted[0]);
  return stop(wrong, doubted, wrong.outcome === 'refused' ? proposal(input, files) : null);
}
