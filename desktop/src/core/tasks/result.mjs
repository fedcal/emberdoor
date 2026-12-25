/**
 * The result of a task, condition by condition (screen E-21). Pure: every fact is given to it.
 *
 *   resultOf({ conditions, claims, has, checks, changed, listed, team, names }) -> { conditions, files, stoodIn }
 *
 *   conditions  those of the analysis, `{ id, text }`
 *   claims      what the file of the proofs says (proofs.mjs): `{ C1: [{ of, kind, name, file, reason }] }`
 *   has(test)   whether the named test is in the project at the commit shown: true, false, or null when not read
 *   checks      what ran on that very commit: `green`, `red`, or `none`
 *   changed     the files that changed, or null when they were not read
 *   listed      the files that the analysis names, or null when it names none
 *   team        the changes of task-team.v1, or null when they were not read
 *
 * The file of the proofs alone never makes a condition proven. There is no total and no overall answer.
 */

/** `proven`, `said` (no result), `test-missing`, `by-hand`, `failed` or `not-proven`. Red wins over all. */
function outcomeOf(proofs, has, checks) {
  const tests = proofs.filter(({ kind }) => kind === 'test');
  const byHand = proofs.some(({ kind }) => kind === 'by-hand');
  if (tests.length === 0 && !byHand) return 'not-proven';
  if (checks === 'red') return 'failed';
  const there = tests.map(has);
  if (there.includes(false)) return 'test-missing';
  // One of the two proofs of the analysis that has nothing leaves the condition without proof.
  if (there.includes(null) || proofs.some(({ kind }) => kind === 'none')) return 'not-proven';
  if (byHand) return 'by-hand';
  return checks === 'green' ? 'proven' : 'said';
}

function conditionOf({ id, text }, proofs, { has, checks }) {
  return { id, text, outcome: outcomeOf(proofs, has, checks), proofs: proofs.map(({ of, kind, name = null, file = null, reason = null }) => ({ of, kind, name, file, reason })) };
}

function filesOf(changed, listed) {
  const none = (state) => ({ state, changed: changed ?? [], outside: [], unchanged: [] });
  if (changed === null) return none('not-read');
  if (listed === null) return none('no-list');
  return { state: 'compared', changed, outside: changed.filter((file) => !listed.includes(file)), unchanged: listed.filter((file) => !changed.includes(file)) };
}

/** Who chose is a name only when one is known for that account. */
function stoodInOf(team, names) {
  if (team === null) return { state: 'not-read', entries: [] };
  const nameOf = (id) => (Object.hasOwn(names, id) ? names[id] : null);
  const entries = team.filter(({ change }) => change === 'stands-in').map(({ agent, kind, by }) => ({ agent, kind, by: nameOf(by.accountId) }));
  return { state: 'read', entries };
}

export function resultOf({ conditions, claims, has, checks, changed, listed, team, names }) {
  return {
    conditions: conditions.map((one) => conditionOf(one, Object.hasOwn(claims, one.id) ? claims[one.id] : [], { has, checks })),
    files: filesOf(changed, listed),
    stoodIn: stoodInOf(team, names),
  };
}
