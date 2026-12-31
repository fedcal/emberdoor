/**
 * What stands in for the engine when it is switched off: `engine` and `runs`, the same two things that main/engine.mjs
 * has (interface 3 of docs/requirements/app-tasks-interfaces.md). Every part is there and nothing starts.
 *
 * With the switch off nothing named `engine` is in the package, so this file is always there and needs no other.
 */
const nothing = () => {};

export const engine = Object.freeze({
  check: async () => Object.freeze({ program: 'not-known', signedIn: 'not-known', plugins: 'not-known', version: null }),
  start: async () => Object.freeze({ state: 'no', reason: 'switched-off' }),
  question: async () => null,
  answer: async () => 'too-late',
  tell: async () => 'over',
  stop: async () => 'over',
  holds: () => Object.freeze([]),
  heldNow: async () => Object.freeze([]),
  release: async () => 'free',
  subscribe: () => nothing,
});

/** No task has a run, nobody takes a seat, and that never changes. Without a run no folder is of another project. */
export const runs = Object.freeze({ of: () => null, watch: () => nothing, seats: () => nothing, homeOf: async (folder) => folder });
