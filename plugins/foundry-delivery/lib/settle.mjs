/**
 * What to write for one task or release, given what the record holds and what the platforms say.
 * A pure function. Node standard library only.
 *
 *   settle({ kind, id, tenant, facts, steps, releases, seams, actor }) ->
 *     { outcome: 'ok' | 'refused' | 'could-not-measure', reason, added, steps, unconfirmed, stated, canState }
 *
 * The record is not believed: anyone who may write to the branch can add a well-formed step. The whole
 * history is computed again from the facts, and nothing is added unless every recorded step is given
 * again, with all it says. That both ways end in one state is not enough.
 *   refused             the facts are there and say something else
 *   could-not-measure   the platform no longer has, or never had, a fact a recorded step names
 *
 * Platforms delete old runs. For that one case a person may state the gap in the delivery file, which is
 * read from the default branch: which facts are gone, and the hash of the one step that rests on them.
 * That step is then taken as it is, unless it is false about a fact that is still there; everything after
 * it is computed from the facts again, and the next step is marked `statement`. Only the first step in
 * doubt can be stated, and `canState` shows its move, so nobody is led to approve a step that somebody
 * forged further on. `stated` is what was used. `unconfirmed` are the numbers of the recorded steps that
 * the facts do not give again; with the outcome ok, the ones a person stated.
 */
import { advance, bytesOf, confirms, evidenceOf, hashOf, sameContent } from './advance.mjs';
import { sameAccount } from './decisions.mjs';

/** Every reference in the facts, and every commit as commit/<id>. */
function referencesIn(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  if (typeof value.ref === 'string') found.add(value.ref);
  if (typeof value.commit === 'string') found.add(`commit/${value.commit}`);
  for (const v of Object.values(value)) referencesIn(v, found);
  return found;
}

/** What is never gone from a platform: what Foundry or a person says, and the items a release lists itself. */
const neverGone = (kind) => ['receipt', 'promotion', 'statement', ...(kind === 'release' ? ['item'] : [])];

/** The facts a step names and the platform does not give. */
const goneFrom = ({ kind }, step, known) => [...new Set([step.cause, ...step.evidence]
  .filter((e) => !neverGone(kind).includes(e.kind) && !known.has(e.ref)).map((e) => e.ref))];

const aboutUs = ({ tenant, kind, id }) => (tenant.statements ?? []).filter((s) => s.subject.kind === kind && s.subject.id === id);

/** The statement about exactly this step, which its hash names, and about every fact missing from it. */
const statementOn = (input, step, refs) => aboutUs(input).find((s) => s.upTo === hashOf(bytesOf(step)) && refs.every((r) => s.refs.includes(r))) ?? null;

const MARK = 'statement/';
const marksOf = (refs, by, steps) => refs.map((ref) => ({ kind: 'statement', ref: `${MARK}${ref}`, status: 'stated', account: by }))
  .filter((m) => !steps.some((s) => s.evidence.some((e) => e.ref === m.ref)));

/** A mark that a person stated something, which no statement of the file says. */
const falseMark = (input, step) => step.evidence.filter((e) => e.kind === 'statement')
  .some((e) => !aboutUs(input).some((s) => s.refs.includes(e.ref.slice(MARK.length)) && sameAccount(s.by, e.account)));

const LISTS = { decision: 'decisions', test: 'tests', deployment: 'deployments', observation: 'observations', candidate: 'candidates' };
/** Whether a step says something of a fact that is still there, and the fact does not. */
function contradicted({ facts }, step) {
  return step.evidence.some((e) => {
    const there = (facts[LISTS[e.kind]] ?? []).filter((f) => f.ref === e.ref);
    // A deployment by hand is marked by the rule, not by the platform.
    const byHand = e.kind === 'deployment' && e.enforcement === 'manual' ? { enforcement: 'manual' } : {};
    return there.length > 0 && !there.some((f) => sameContent(evidenceOf([e.kind, { ...f, ...byHand }]), e));
  });
}

/** The platforms give this very move, in the same second, and for something else: then nothing is gone. */
function givenOtherwise(again, step) {
  const same = again[step.seq - 1];
  return Boolean(same) && same.from === step.from && same.to === step.to && same.at === step.at;
}

export function settle(input) {
  const recorded = input.steps;
  const known = referencesIn([input.facts, input.releases]);
  const compare = (base, marks) => {
    // After a stated step the facts say too little of the time until the next one: without the run that
    // failed, the work would seem to go on at once. So it is asked again from the next recorded step,
    // where every earlier fact is still seen.
    const resumeAt = base.length ? recorded[base.length]?.at : undefined;
    const again = [...base, ...advance({ ...input, steps: base, resumeAt })];
    return { again, marks, doubted: recorded.slice(base.length).filter((s) => !confirms(again, s) || falseMark(input, s)) };
  };
  const plain = compare([], []);
  const stop = (outcome, reason, canState = null) => ({ outcome, reason, added: [], steps: recorded, unconfirmed: plain.doubted.map((s) => s.seq), stated: [], canState });
  const refuse = (step, again) => {
    const [mine, theirs] = [recorded.at(-1).to, again.at(-1)?.to ?? 'no state'];
    return stop('refused', mine === theirs ? `step ${step.seq} of the record says something that the platforms do not` : `the record says ${mine}, and the platforms give ${theirs}: they do not say what step ${step.seq} says`);
  };

  // One step at a time: a statement lets one step stand, and everything after it is computed again.
  let c = plain;
  let taken = [];
  while (c.doubted.length) {
    const [step] = c.doubted;
    const refs = goneFrom(input, step, known);
    if (!refs.length || givenOtherwise(c.again, step) || contradicted(input, step) || falseMark(input, step)) return refuse(step, c.again);
    const s = statementOn(input, step, refs);
    if (!s) {
      return stop('could-not-measure', `the record names ${refs[0]}, which the platform does not give`,
        { refs, upTo: hashOf(bytesOf(step)), step: { seq: step.seq, from: step.from, to: step.to, at: step.at } });
    }
    taken = [...taken, { seq: step.seq, refs }];
    c = compare(recorded.slice(0, recorded.indexOf(step) + 1), [...c.marks, ...marksOf(refs, s.by, recorded)]);
  }
  const added = advance({ ...input, stated: c.marks });
  return { outcome: 'ok', reason: null, added, steps: [...recorded, ...added], unconfirmed: taken.map((t) => t.seq), stated: taken.flatMap((t) => t.refs), canState: null };
}
