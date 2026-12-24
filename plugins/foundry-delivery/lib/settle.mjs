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
 * read from the default branch: which facts are gone, and the hash of the last step looked at. The steps
 * up to that one are then taken as they are, everything after is computed from the facts, and the next
 * step is marked `statement`. `canState` is what such a statement would have to name; `stated` what one did.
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

/** What the person stated about this subject, when it covers the doubt exactly; otherwise null. */
function statementFor({ tenant, kind, id, steps }, doubt) {
  for (const s of tenant.statements ?? []) {
    if (s.subject.kind !== kind || s.subject.id !== id || !doubt.refs.every((r) => s.refs.includes(r))) continue;
    // The hash names one step, and through `previous` every step before it.
    const upTo = steps.findIndex((x) => hashOf(bytesOf(x)) === s.upTo);
    if (upTo >= doubt.last) return { covered: upTo + 1, refs: doubt.refs, by: s.by };
  }
  return null;
}

/** The facts a doubted step names and the platform does not give, when the first doubt is one of those. */
function goneIn(doubted, input) {
  const known = referencesIn([input.facts, input.releases]);
  // These come from Foundry or from a person, so the platform cannot have deleted them.
  const ours = ['receipt', 'promotion', 'statement'];
  const goneOf = (s) => [s.cause, ...s.evidence].filter((e) => !ours.includes(e.kind) && !known.has(e.ref)).map((e) => e.ref);
  const refs = [...new Set(doubted.flatMap(goneOf))];
  return { refs, first: doubted.length > 0 && goneOf(doubted[0]).length > 0 };
}

const marksOf = (refs, by, steps) => refs.map((ref) => ({ kind: 'statement', ref: `statement/${ref}`, status: 'stated', account: by }))
  .filter((m) => !steps.some((s) => s.evidence.some((e) => e.ref === m.ref)));

export function settle(input) {
  const recorded = input.steps;
  const compare = (base, stated) => {
    const again = [...base, ...advance({ ...input, steps: base })];
    const added = advance({ ...input, stated });
    const steps = [...recorded, ...added];
    return { added, steps, again, agree: steps.at(-1)?.to === again.at(-1)?.to, doubted: recorded.filter((s) => !base.includes(s) && !confirms(again, s)) };
  };
  const plain = compare([], []);
  const done = (c, outcome, reason, more = {}) => ({
    outcome, reason, added: outcome === 'ok' ? c.added : [], steps: outcome === 'ok' ? c.steps : recorded, unconfirmed: plain.doubted.map((s) => s.seq), stated: [], canState: null, ...more,
  });
  if (plain.agree) return done(plain, 'ok', null);

  const gone = goneIn(plain.doubted, input);
  if (gone.refs.length) {
    const last = recorded.lastIndexOf(plain.doubted.at(-1));
    const statement = gone.first ? statementFor(input, { refs: gone.refs, last }) : null;
    if (statement) {
      const c = compare(recorded.slice(0, statement.covered), marksOf(statement.refs, statement.by, recorded));
      if (c.agree) return done(c, 'ok', null, { stated: statement.refs });
    }
    const canState = gone.first ? { refs: gone.refs, upTo: hashOf(bytesOf(recorded[last])) } : null;
    return done(plain, 'could-not-measure', `the record names ${gone.refs[0]}, which the platform does not give`, { canState });
  }
  return done(plain, 'refused', `the record says ${recorded.at(-1).to}, and the platforms give ${plain.again.at(-1)?.to ?? 'no state'}`);
}
