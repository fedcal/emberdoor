/** What the page of a task is made of, worked out from its step (step-of.mjs). It knows no part by name. */
import { HALTS, STATIONS } from './steps.mjs';

/** The parts that draw something at this step, from the top of the page to the bottom. */
export const panelsAt = (parts, step) => parts.filter(({ place, panel }) => place === 'task' && panel.steps.includes(step)).toSorted((one, other) => one.panel.order - other.panel.order);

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
