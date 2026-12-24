/**
 * What the pages say of a release, from the promotions of a delivery cycle (demo-cycle.mjs tells their form). It
 * adds nothing: each step comes from something the cycle says, and a proof that is missing is not a proof that failed.
 *
 * A step is `{ id, place, state, say }`: `place` is the team's own name of an environment, or null for a step the app
 * names; `state` one of `done`, `wait`, `stop`, `blind`, `todo`; `say` the key and the values of its words.
 */

/** Only this waits for a person: one that is blocked waits for who has to bring the proofs. */
export const canBeDecided = ({ status, blockers }) => status === 'waiting' && blockers.length === 0;

const PASSED = 'passed';
const FAILED = 'failed';
const countOf = (evidence, result) => evidence.filter((e) => e.result === result).length;

function checksOf({ evidence }) {
  const [count, passed] = [evidence.length, countOf(evidence, PASSED)];
  const state = count > 0 && passed === count ? 'done' : countOf(evidence, FAILED) > 0 ? 'stop' : 'blind';
  return { id: 'checks', place: null, state, say: count > 0 ? ['cycle.say.checks', { passed, count }] : ['cycle.say.no-checks'] };
}

function decisionOf(promotion) {
  const { status, enforcedBy } = promotion;
  const step = (state, say) => ({ id: 'decision', place: null, state, say });
  if (status !== 'waiting') return step(status === 'approved' ? 'done' : 'stop', [`cycle.say.${status}`]);
  if (!canBeDecided(promotion)) return step('todo', ['cycle.say.blocked']);
  return step('wait', enforcedBy ? ['cycle.say.on-platform', { platform: enforcedBy }] : ['cycle.say.yours']);
}

export function stepsOf(promotion) {
  const { from, to, status } = promotion;
  return [
    { id: 'from', place: from, state: 'done', say: ['cycle.say.here'] }, checksOf(promotion), decisionOf(promotion),
    // An approval noted here moves nothing, so the last step is never done because of it.
    { id: 'to', place: to, state: 'todo', say: [status === 'rejected' ? 'cycle.say.stays' : 'cycle.say.not-yet'] },
  ];
}

/** The environments that the promotions name, in the order in which a release goes through them. */
export function placesOf(promotions) {
  const names = [...new Set(promotions.flatMap(({ from, to }) => [from, to]))];
  const before = (name, seen = []) => Math.max(0, ...promotions.filter(({ to, from }) => to === name && !seen.includes(from)).map(({ from }) => 1 + before(from, [...seen, name])));
  return names.toSorted((a, b) => before(a) - before(b));
}
