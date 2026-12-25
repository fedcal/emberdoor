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

/** `running` has the writes that this app is sending at this moment: they are on the disk as unknown, and are not unknown yet. */
export function createKeeper({ dataStore, history, now, adapters }) {
  const open = createOpenWrites(dataStore);
  const running = new Set();
  const writers = writersIn(adapters);
  const list = () => open.list().catch(() => null);
  return {
    running,
    now,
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
     * those are not what this write is looking for.
     */
    async known({ writeId, change: { place }, task }, what) {
      const told = task === null ? [] : (await history.read(task).catch(() => ({ entries: [] }))).entries.filter((entry) => entry.what === 'write' && entry.id !== writeId).map(({ write }) => write);
      const others = ((await list()) ?? []).filter((one) => one.writeId !== writeId).map(({ change, calls }) => ({ place: change.place, calls }));
      // The history is a file that may have been touched: a line that is not one of a write says nothing.
      const here = [...told, ...others].filter((one) => String(one?.place).toLowerCase() === place.toLowerCase() && Array.isArray(one.calls));
      return [...new Set(here.flatMap(({ calls }) => calls.filter((call) => call?.what === what && typeof call.made === 'string').map(({ made }) => made)))];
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
