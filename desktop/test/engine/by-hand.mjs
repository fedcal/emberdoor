/** The port in front of a program that a test makes by hand, for what no tidy program does. */
import { createEngine } from '../../src/core/engine/port.mjs';
import { emptyRoom, enter, seen } from '../../src/core/engine/room.mjs';
import { handClock } from './clock.mjs';
import { ofRuns, print } from './stand-in.mjs';

export const never = () => new Promise(() => {});
/** What a promise has answered by now, or 'pending'. */
export const byNow = (promise) => Promise.race([promise, new Promise((resolve) => { setImmediate(resolve, 'pending'); })]);

/** `program` has the parts that the test needs. `say` is what the program of the last start says things with. */
export function withProgram(program = {}, given = {}) {
  const [events, notes, clock] = [[], [], handClock()];
  let made = 0;
  let tell = null;
  const start = async (what) => { tell = what.say; return program.start ? program.start(what) : { state: 'started' }; };
  const engine = createEngine({
    program: { stop: async () => {}, left: async () => [], forget: async () => {}, ...program, start }, clock, newId: () => { made += 1; return `r-${made}`; },
    print, approved: async () => true, resultsNow: async () => 'none', delivered: async () => 'passed', branchNow: async () => 'c1', note: (name) => notes.push(name), ...given,
  });
  engine.subscribe(ofRuns((one) => events.push(one)));
  const room = (runId = 'r-1') => seen(events.filter((one) => one.runId === runId).reduce(enter, emptyRoom()), clock.now());
  return { engine, clock, events, notes, room, say: (...news) => tell(...news), kinds: () => events.map(({ kind }) => kind) };
}
