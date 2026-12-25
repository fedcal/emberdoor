/**
 * What every part of a write shares: who writes for which place, the records on the disk, and the rule that an unknown write
 * stops all the others. Only src/services/tasks/writes.mjs makes one.
 */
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
    /** Why nothing may be sent now, or null. */
    async stop() {
      const all = await list();
      if (all === null) return 'list-not-read';
      return all.some((one) => isUnknown(one) && !running.has(one.writeId)) ? 'one-is-unknown' : null;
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
