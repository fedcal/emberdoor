/**
 * What to write for one task or release, given what the record holds and what the platforms say.
 * A pure function. Node standard library only.
 *
 *   settle({ kind, id, tenant, facts, steps, releases, seams, actor }) ->
 *     { outcome: 'ok' | 'refused' | 'could-not-measure', reason, added, steps, unconfirmed, stated, canState }
 *
 * The record is not believed: anyone who may write to the branch can add a well-formed step. The whole
 * history is computed again from the facts, and nothing is added unless both ways end in one state.
 *   refused             the facts are all there and say something else
 *   could-not-measure   the platform no longer has, or never had, a fact a recorded step names
 *
 * Platforms delete old runs. For that one case a person may state the gap in the delivery file, which is
 * read from the default branch: which facts are gone, and the hash of the one step that rests on them.
 * That step is then taken as it is, everything after it is computed from the facts again, and the next
 * step is marked `statement`. Only the first step in doubt can be stated, and `canState` shows its move,
 * so nobody is led to approve a step that somebody forged further on. `stated` is what was used.
 * `unconfirmed` are the numbers of the recorded steps that the facts do not give again.
 */
import { advance, bytesOf, confirms, hashOf } from './advance.mjs';

/** Every reference in the facts, and every commit as commit/<id>. */
function referencesIn(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  if (typeof value.ref === 'string') found.add(value.ref);
  if (typeof value.commit === 'string') found.add(`commit/${value.commit}`);
  for (const v of Object.values(value)) referencesIn(v, found);
  return found;
}

/** The facts a step names and the platform does not give. What Foundry or a person says is never one. */
function goneFrom(step, known) {
  const ours = ['receipt', 'promotion', 'statement'];
  return [...new Set([step.cause, ...step.evidence].filter((e) => !ours.includes(e.kind) && !known.has(e.ref)).map((e) => e.ref))];
}

/** The statement about exactly this step, which its hash names, and about every fact missing from it. */
const statementOn = ({ tenant, kind, id }, step, refs) => (tenant.statements ?? [])
  .find((s) => s.subject.kind === kind && s.subject.id === id && s.upTo === hashOf(bytesOf(step)) && refs.every((r) => s.refs.includes(r))) ?? null;

const marksOf = (refs, by, steps) => refs.map((ref) => ({ kind: 'statement', ref: `statement/${ref}`, status: 'stated', account: by }))
  .filter((m) => !steps.some((s) => s.evidence.some((e) => e.ref === m.ref)));

export function settle(input) {
  const recorded = input.steps;
  const known = referencesIn([input.facts, input.releases]);
  const compare = (base, marks) => {
    const again = [...base, ...advance({ ...input, steps: base })];
    const added = advance({ ...input, stated: marks });
    const steps = [...recorded, ...added];
    return { added, steps, again, agree: steps.at(-1)?.to === again.at(-1)?.to, doubted: recorded.slice(base.length).filter((s) => !confirms(again, s)) };
  };
  const plain = compare([], []);
  const done = (c, outcome, reason, more = {}) => ({
    outcome, reason, added: outcome === 'ok' ? c.added : [], steps: outcome === 'ok' ? c.steps : recorded, unconfirmed: plain.doubted.map((s) => s.seq), stated: [], canState: null, ...more,
  });
  // One step at a time: a statement lets one step stand, and everything after it is computed again.
  let c = plain;
  let marks = [];
  let stated = [];
  while (!c.agree) {
    const [step] = c.doubted;
    const refs = step ? goneFrom(step, known) : [];
    const s = refs.length ? statementOn(input, step, refs) : null;
    if (!s) {
      const gone = c.doubted.flatMap((x) => goneFrom(x, known))[0];
      if (!gone) return done(plain, 'refused', `the record says ${recorded.at(-1).to}, and the platforms give ${c.again.at(-1)?.to ?? 'no state'}`);
      const canState = refs.length ? { refs, upTo: hashOf(bytesOf(step)), step: { seq: step.seq, from: step.from, to: step.to, at: step.at } } : null;
      return done(plain, 'could-not-measure', `the record names ${gone}, which the platform does not give`, { canState });
    }
    marks = [...marks, ...marksOf(refs, s.by, recorded)];
    stated = [...stated, ...refs];
    c = compare(recorded.slice(0, recorded.indexOf(step) + 1), marks);
  }
  return done(c, 'ok', null, { stated });
}
