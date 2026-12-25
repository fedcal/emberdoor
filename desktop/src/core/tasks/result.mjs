/**
 * The result of a task, condition by condition (screen E-21). Pure: every fact is given to it.
 *
 *   resultOf({ conditions, proofs, runs, head, changed, listed, team, names }) ->
 *     { conditions, groups, unrecognised, files, stoodIn }
 *
 *   conditions  those of the approved analysis, `{ id, text }`
 *   proofs      `{ C1: a run that proves it, or { said: who worked } }`; a condition without one is not proven
 *   runs        `{ kind, where: 'computer'|'github', status: 'pass'|'fail'|'could-not-measure', ran, skipped, commit }`
 *   head        the commit of the branch, or null when it was not read
 *   changed     the files that changed, or null when they were not read
 *   listed      the files that the analysis names, or null when it names none
 *   team        the changes of task-team.v1, or null when they were not read
 *
 * There is no total and no overall answer: code, functional and checks say three different things.
 */

export const KINDS = Object.freeze(['code', 'functional', 'checks']);

/** `done` only for a pass that ran something, on the commit that the branch has now. */
function outcomeOf(run, head) {
  if (run.status === 'fail') return 'failed';
  if (run.status !== 'pass' || !(run.ran > 0)) return 'not-run';
  if (!head || !run.commit) return 'not-proven';
  return run.commit === head ? 'done' : 'earlier';
}

function conditionOf({ id, text }, proof, head) {
  if (!proof) return { id, text, outcome: 'not-proven', proof: null };
  if (proof.said) return { id, text, outcome: 'said', proof };
  return { id, text, outcome: outcomeOf(proof, head), proof };
}

/** The outcome of several runs of one place is the worst of them. */
const WORST = Object.freeze(['failed', 'not-run', 'not-proven', 'earlier', 'done']);
const worstOf = (runs, head) => WORST.find((one) => runs.some((run) => outcomeOf(run, head) === one));
/** A group has no run at all (`not-done`), or one that says nothing (`not-proven`). */
const SAID = Object.freeze({ done: 'passed', failed: 'failed', earlier: 'earlier', 'not-run': 'not-proven', 'not-proven': 'not-proven' });

function groupOf(kind, runs, head) {
  const mine = runs.filter((run) => run.kind === kind);
  if (mine.length === 0) return { kind, outcome: 'not-done', where: null, differs: false, runs: [] };
  const [github, computer] = ['github', 'computer'].map((where) => mine.filter((run) => run.where === where));
  const counted = github.length > 0 ? github : computer;
  const differs = github.length > 0 && computer.length > 0 && worstOf(github, head) !== worstOf(computer, head);
  return { kind, outcome: SAID[worstOf(counted, head)], where: counted[0].where, differs, runs: counted };
}

function filesOf(changed, listed) {
  const none = (state) => ({ state, outside: [], unchanged: [] });
  if (changed === null) return none('not-read');
  if (listed === null) return none('no-list');
  return { state: 'compared', outside: changed.filter((file) => !listed.includes(file)), unchanged: listed.filter((file) => !changed.includes(file)) };
}

/** Who chose is a name only when one is known for that account. */
function stoodInOf(team, names) {
  if (team === null) return { state: 'not-read', entries: [] };
  const nameOf = (id) => (Object.hasOwn(names, id) ? names[id] : null);
  const entries = team.filter(({ change }) => change === 'stands-in').map(({ agent, kind, by }) => ({ agent, kind, by: nameOf(by.accountId) }));
  return { state: 'read', entries };
}

export function resultOf({ conditions, proofs, runs, head, changed, listed, team, names }) {
  return {
    conditions: conditions.map((one) => conditionOf(one, Object.hasOwn(proofs, one.id) ? proofs[one.id] : null, head)),
    groups: KINDS.map((kind) => groupOf(kind, runs, head)),
    unrecognised: [...new Set(runs.map(({ kind }) => kind).filter((kind) => !KINDS.includes(kind)))],
    files: filesOf(changed, listed),
    stoodIn: stoodInOf(team, names),
  };
}
