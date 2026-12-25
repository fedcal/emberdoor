/**
 * What every part of a write shares: who writes for which place, the records on the disk, and the rule that an unknown write
 * holds its task and its item (core/tasks/write-holds.mjs). Only src/services/tasks/writes.mjs makes one.
 */
import { areInTheWay } from '../../core/tasks/write-holds.mjs';
import { overallOf, isUnknown, providerOf, resultOf } from '../../core/tasks/write-rules.mjs';
import { createOpenWrites } from './open-writes.mjs';

/** `adapters` has those that write under their name, and `jiraProgram.writes`. Nothing is asked of them here. */
function writersIn({ githubWrite, githubMerge, githubDeploy, githubProduction, jiraProgram }) {
  return [githubWrite, githubMerge, githubDeploy, githubProduction, jiraProgram?.writes].filter(Boolean);
}

/**
 * `running` has the writes that this app is sending at this moment: they are on the disk as unknown, and are not unknown yet.
 * `begun` has all that this run of the app has sent, also when they are over: of the others nobody here has seen the end.
 * `uptime()` is how many milliseconds this run of the app has lasted, whatever the clock of the computer says.
 */
export function createKeeper({ dataStore, history, now, uptime, adapters }) {
  const open = createOpenWrites(dataStore);
  const running = new Set();
  const writers = writersIn(adapters);
  const list = () => open.list().catch(() => null);
  return {
    running,
    begun: new Set(),
    now,
    uptime,
    time: () => now().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    writerOf: ({ kind, place }) => writers.find(({ provider, kinds }) => provider === providerOf(place) && kinds.includes(kind)) ?? null,
    list,
    put: open.put,
    drop: open.drop,
    begin: open.begin,
    find: async (writeId) => (await list())?.find((one) => one.writeId === writeId) ?? null,
    /**
     * Why this write may not be sent now, or null: `{ detail, writeId }`, with the one that has to be looked at first. A list that
     * cannot be read stops every write, because nobody knows what is held.
     */
    async stop(write) {
      const all = await list();
      if (all === null) return { detail: 'list-not-read' };
      const first = all.find((one) => isUnknown(one) && !running.has(one.writeId) && areInTheWay(write, one));
      return first ? { detail: 'one-is-unknown', writeId: first.writeId } : null;
    },
    /**
     * The numbers of the things of this kind that other writes made, as far as the open list and the history of the same task tell:
     * those are not what this write is looking for. `isWhole` is false when the history, or a line of it, could not be read.
     */
    async known({ writeId, change: { place }, task }, what) {
      const { state, entries } = await history.read(task ?? writeId).catch(() => ({ state: 'damaged', entries: [] }));
      const told = entries.filter((entry) => entry.what === 'write' && entry.id !== writeId).map(({ write }) => write);
      const others = ((await list()) ?? []).filter((one) => one.writeId !== writeId).map(({ change, calls }) => ({ place: change.place, calls }));
      const here = [...told, ...others].filter((one) => one.place.toLowerCase() === place.toLowerCase());
      const numbers = [...new Set(here.flatMap(({ calls }) => calls.filter((call) => call.what === what && call.made).map(({ made }) => made)))];
      return { numbers, isWhole: state === 'found' || state === 'absent' };
    },
    /** The history first: if the app ends between the two, the write is told again and never lost. */
    async settle(record, more = {}) {
      const { kind, place, target } = record.change;
      await history.add(record.task ?? record.writeId, { what: 'write', id: record.writeId, write: { ...resultOf(record), kind, place, target }, ...more });
      const left = record.calls.some(({ outcome }) => outcome !== 'done') && overallOf(record.calls) !== 'refused';
      if (!left || more.letGo) await open.drop(record.writeId);
    },
  };
}
