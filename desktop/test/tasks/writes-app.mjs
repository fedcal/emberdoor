/** The service of the writes over a disk in memory and the stand-in of a platform, with the changes that its tests ask for. */
import { createMemoryStore } from '../memory-store.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { createStandInWriter } from './writer.mjs';

export const PLACE = 'example/orders';
export const TASK = 'github:example/orders#70';
export const OTHER = 'github:example/orders#71';
export const MOVE = { kind: 'state', place: PLACE, target: TASK, with: { item: null, from: 'Todo', to: 'Done' } };
export const MAKE = { kind: 'create', place: PLACE, target: null, with: { title: 'Export', text: 'By hand', project: null } };
export const THREE = [{ what: 'issue', after: 'Export', makes: '70' }, { what: 'project', after: 'Orders' }, { what: 'status', after: 'To do' }];

/** An app over one disk. `again()` is the same computer after the app was started anew. `run.ms` is how long this run of it has lasted. */
export function app({ answer = true, memory = createMemoryStore(), clock = { at: Date.parse('2026-12-25T10:00:00Z') }, ...given } = {}) {
  const run = { ms: 0 };
  const writer = given.writer ?? createStandInWriter(given);
  const said = { answer, dialogs: [], during: () => {} };
  const leaving = [];
  const now = () => new Date(clock.at);
  const history = createHistory({ dataStore: memory.store, now });
  /** The tasks that are on this computer: the service only asks for their ids. */
  const local = given.local ?? [];
  const store = { entries: async () => { if (local instanceof Error) throw local; return { tasks: local.map((id) => ({ id })) }; } };
  const askToConfirm = async (dialog) => { said.dialogs.push(dialog); await said.during(); if (said.answer instanceof Error) throw said.answer; return said.answer; };
  const writes = createWrites({ dataStore: memory.store, askToConfirm, githubWrite: writer, onQuit: (finish) => leaving.push(finish), tasks: { history, store }, now, uptime: () => run.ms });
  return {
    writes, writer, history, memory, clock, run, said, leave: () => Promise.all(leaving.map((finish) => finish())),
    again: (more = {}) => app({ writer, memory, clock, ...more }),
    async press(change = MOVE, about = undefined) {
      const { preview, ...no } = await writes.prepare(change, about);
      return preview ? writes.send(preview.id) : no;
    },
  };
}
export const endsOf = ({ outcome, calls }) => [outcome, ...calls.map((call) => call.outcome)];
