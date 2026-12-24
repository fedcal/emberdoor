/**
 * What to write for one task or release, given what the record holds and what the platforms say.
 * A pure function. Node standard library only.
 *
 *   settle({ kind, id, tenant, facts, steps, releases, seams, actor }) ->
 *     { outcome: 'ok' | 'refused' | 'could-not-measure', reason, added, steps, unconfirmed }
 *
 * The record is not believed: anyone who may write to the branch can add a well-formed step. The whole
 * history is computed again from the facts, and nothing is added unless both ways end in one state.
 *   refused             the facts are all there and say something else
 *   could-not-measure   the platform no longer has, or never had, a fact a recorded step names
 * `unconfirmed` are the numbers of the recorded steps that the facts do not give again.
 */
import { advance, confirms, replay } from './advance.mjs';

/** Every reference in the facts, and every commit as commit/<id>. */
function referencesIn(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  if (typeof value.ref === 'string') found.add(value.ref);
  if (typeof value.commit === 'string') found.add(`commit/${value.commit}`);
  for (const v of Object.values(value)) referencesIn(v, found);
  return found;
}

export function settle(input) {
  const recorded = input.steps;
  const added = advance(input);
  const again = replay(input);
  const steps = [...recorded, ...added];
  const unconfirmed = recorded.filter((s) => !confirms(again, s)).map((s) => s.seq);
  const done = (outcome, reason) => ({ outcome, reason, added: outcome === 'ok' ? added : [], steps: outcome === 'ok' ? steps : recorded, unconfirmed });
  if (steps.at(-1)?.to === again.at(-1)?.to) return done('ok', null);

  const known = referencesIn([input.facts, input.releases]);
  const doubted = recorded.filter((s) => unconfirmed.includes(s.seq));
  const gone = doubted.flatMap((s) => [s.cause, ...s.evidence].map((e) => e.ref)).find((ref) => !known.has(ref));
  if (gone) return done('could-not-measure', `the record names ${gone}, which the platform does not give`);
  return done('refused', `the record says ${recorded.at(-1).to}, and the platforms give ${again.at(-1)?.to ?? 'no state'}`);
}
