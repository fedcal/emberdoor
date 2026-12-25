/**
 * The services of the tasks, made once, one after the other. Each is `({ …ports, tasks }) => service`: the ports are what
 * main/wiring.mjs has (the project, the dialog, the adapters of computer/tasks) and `tasks` has the services made before
 * it. The parts find all of them in `given.tasks`. A slice replaces its own file, and nothing here changes.
 *
 * The function that writes an approval goes to the service `approvals` and to nothing else, which also answers a trial:
 * the others can read the approvals, and a service that would hand the function on stops the app.
 */
import { createApprovals } from './approvals.mjs';
import { createAutomatic } from './automatic.mjs';
import { createDrafts } from './drafts.mjs';
import { createFacts } from './facts.mjs';
import { createHistory } from './history.mjs';
import { createProduction } from './production.mjs';
import { createStore } from './store.mjs';
import { createTrial } from './trial.mjs';
import { createWrites } from './writes.mjs';

/** The only one that may write an approval. */
const APPROVES = 'approvals';

export const MAKERS = Object.freeze([
  ['store', createStore], ['facts', createFacts], ['drafts', createDrafts], ['history', createHistory], ['writes', createWrites],
  [APPROVES, createApprovals], ['automatic', createAutomatic], ['trial', createTrial], ['production', createProduction],
]);

export async function createTaskServices({ approvalFiles, ...ports }, makers = MAKERS) {
  const { write, ...reading } = approvalFiles ?? {};
  let made = Object.freeze({});
  for (const [name, make] of makers) {
    const files = Object.freeze(name === APPROVES ? { ...reading, write } : reading);
    const service = await make(Object.freeze({ ...ports, approvalFiles: files, tasks: made }));
    if (write && Object.values(service ?? {}).includes(write)) throw new Error(`the service ${name} gives away the function that writes an approval`);
    made = Object.freeze({ ...made, [name]: service });
  }
  return made;
}
