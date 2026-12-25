/** What the page of a task is made of, worked out from its step (step-of.mjs). It knows no part by name. */
import { HALTS, STATIONS } from './steps.mjs';

/** The parts that draw something at this step, from the top of the page to the bottom. */
export const panelsAt = (parts, step) => parts.filter(({ place, panel }) => place === 'task' && panel.steps.includes(step)).toSorted((one, other) => one.panel.order - other.panel.order);

/** Whether the app has a page of this name, which a switch can leave out. */
export const hasPage = (parts, id) => parts.some((part) => part.id === id && part.place === 'page');

/** The reasons of a step that is only the first one because nothing says which it is. */
const NOWHERE = Object.freeze(['task.why.unread', 'task.why.unmapped', 'task.why.unknown']);
export const isPlaced = ({ why: [reason] }) => !NOWHERE.includes(reason);
/** The state of the platform is what the app does not know, and a person can say which step it is. */
export const canBePlaced = (step, { fields: { state } }) => !isPlaced(step) && state.read !== null && step.why[1].state === state.read;

/** How the place where the task is looks, by whose turn it is. The states are those of `CycleLine`. */
const HERE = Object.freeze({ me: 'wait', 'someone-else': 'run', platform: 'run', engine: 'run', nobody: 'done', 'not-known': 'blind' });

/** The seven places of the strip, as `{ id, state }`. When nobody knows how far a stopped task was, none is lit. */
export function stripOf({ step, at, waitsFor }) {
  const here = STATIONS.findIndex(({ steps }) => steps.includes(at));
  const stateOf = (i) => {
    if (here < 0) return 'blind';
    if (i !== here) return i < here ? 'done' : 'todo';
    return HALTS.includes(step) ? 'stop' : HERE[waitsFor];
  };
  return STATIONS.map(({ id }, i) => ({ id, state: stateOf(i) }));
}

/** The names of the platforms, the same in every language. */
export const PLATFORMS = Object.freeze({ github: 'GitHub', jira: 'Jira' });

/** The page of a task on its platform, as the browser will ask for it, or null. */
export function pageOf(task) {
  const url = task?.source.url;
  if (typeof url !== 'string' || !URL.canParse(url)) return null;
  const { protocol, username, password, href, host } = new URL(url);
  return protocol === 'https:' && !username && !password ? { address: href, host } : null;
}
