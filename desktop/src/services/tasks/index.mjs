/**
 * The services of the tasks, made once, one after the other. Each is `({ …ports, tasks }) => service`: the ports are what
 * main/wiring.mjs has (the project, the dialog, the adapters of computer/tasks) and `tasks` has the services made before
 * it. The parts find all of them in `given.tasks`. A slice replaces its own file, and nothing here changes.
 *
 * The function that writes an approval goes to the service `approvals` and to nothing else, which also answers a trial:
 * the others can read the approvals, and a service that would hand the function on stops the app. What cannot be seen from
 * outside is a function of `approvals` that calls it: each of those asks the dialog itself, and a review looks at it.
 */
import { createApprovals } from './approvals.mjs';
import { createAutomatic } from './automatic.mjs';
import { createDrafts } from './drafts.mjs';
import { createFacts } from './facts.mjs';
import { createHistory } from './history.mjs';
import { createProduction } from './production.mjs';
import { createRecord } from './record.mjs';
import { createStore } from './store.mjs';
import { createTrial } from './trial.mjs';
import { createWrites } from './writes.mjs';

/** The only one that may write an approval. */
const APPROVES = 'approvals';

export const MAKERS = Object.freeze([
  ['store', createStore], ['facts', createFacts], ['record', createRecord], ['drafts', createDrafts], ['history', createHistory], ['writes', createWrites],
  [APPROVES, createApprovals], ['automatic', createAutomatic], ['trial', createTrial], ['production', createProduction],
]);

/** What can be got at from a value in one step: its fields, listed or not, what a list, a map or a set holds, and what it inherits. */
function within(value) {
  const read = (key) => { try { return value[key]; } catch { return null; } };
  const held = value instanceof Map ? [...value].flat() : value instanceof Set ? [...value] : [];
  return [...Reflect.ownKeys(value).map(read), ...held, Object.getPrototypeOf(value)];
}
/** Whether `wanted` can be got at from `value`, at any depth. */
function reaches(value, wanted) {
  const seen = new Set([value]);
  for (const one of seen) {
    if (one === wanted) return true;
    if (one !== null && (typeof one === 'object' || typeof one === 'function')) for (const next of within(one)) seen.add(next);
  }
  return false;
}

export async function createTaskServices({ approvalFiles, ...ports }, makers = MAKERS) {
  const { write, ...reading } = approvalFiles ?? {};
  let made = Object.freeze({});
  /** Each as `{ approval, valid }`, judged by the service of the approvals; null until it is there. It throws when it could not judge. */
  const approvalsOf = async (task, how) => made[APPROVES]?.of(task, how) ?? null;
  const latestOf = async (task) => made[APPROVES].latest(task.id);
  const lostOf = (task) => made[APPROVES]?.lostAsKnown?.(task) ?? null;
  for (const [name, make] of makers) {
    const files = Object.freeze(name === APPROVES ? { ...reading, write } : reading);
    // Frozen, so that no part puts a function of its own in the place of one that others believe, such as `approvals.of`.
    const service = Object.freeze(await make(Object.freeze({ ...ports, approvalsOf, latestOf, lostOf, approvalFiles: files, tasks: made })));
    if (write && reaches(service, write)) throw new Error(`the service ${name} gives away the function that writes an approval`);
    made = Object.freeze({ ...made, [name]: service });
  }
  return made;
}
