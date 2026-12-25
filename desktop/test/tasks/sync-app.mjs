/** The computer's side of reading a task again (slice W4), over the real store, history and writes, with stand-ins of the platform. */
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { written } from '../../src/core/tasks/merge-fields.mjs';
import { notRead } from '../../src/core/tasks/platform.mjs';
import { createAgain } from '../../src/parts/taskSync/again.mjs';
import { commands } from '../../src/parts/taskSync/computer.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { testHost } from '../host.mjs';
import { createStandInPlatform, taskFrom } from './platform.mjs';
import { app as writesApp, TASK } from './writes-app.mjs';

export const PROJECT = '/work/orders';
export const START = { title: 'A', text: 'x', state: 'open' };
const settle = () => new Promise((resolve) => { setImmediate(resolve); });

/** The project of the page. `close()` is a person who opens another one. */
function createProject() {
  let folder = PROJECT;
  const left = new AbortController();
  return {
    project: {
      folder: () => folder, need: () => folder, left: () => left.signal, changing: (act) => act,
      seen(request) { if (request?.project !== folder) throw new CommandError('other-project'); return folder; },
    },
    close() { folder = '/work/other'; left.abort(); },
  };
}

/** The asking again by itself, with time in the hands of the test. */
function createMinutes(clock) {
  const waiting = [];
  const again = createAgain({ after: (act) => { waiting.push(act); return () => { const at = waiting.indexOf(act); if (at >= 0) waiting.splice(at, 1); }; } });
  async function minute() { clock.at += 60_000; for (const act of waiting.splice(0)) act(); for (let i = 0; i < 20; i += 1) await settle(); }
  return { waiting, again, minute };
}

/** An app with one task that both sides know. `net.on` is whether the platform answers, `minute()` lets a minute go by. */
export async function opened({ steps = [{ what: 'title', after: 'B' }], goes, values = { title: 'A' }, answer = true, tasks = [taskFrom(START)] } = {}) {
  const memory = createMemoryStore();
  const { project, close } = createProject();
  const store = createStore({ dataStore: memory.store, project, digest: createDigest() });
  const { writes, writer, history, said } = writesApp({ memory, answer, steps, goes, values });
  const stand = createStandInPlatform({ tasks });
  const net = { on: true, reads: 0, during: () => {} };
  const platform = { ...stand, async read(id) { net.reads += 1; const found = net.on ? net.answer ?? await stand.read(id) : notRead('no-network'); await net.during(); return found; } };
  const clock = { at: Date.parse('2026-12-25T11:50:00Z') };
  const { waiting, again, minute } = createMinutes(clock);
  const told = [];
  // With `said.refuses` the store takes no record, and says so without an error.
  const strict = { ...store, save: async (records, more) => (said.refuses ? { repaired: [], refused: records.map(({ id }) => ({ id })) } : store.save(records, more)) };
  const given = testHost({ project, tasks: { store: strict, writes, history }, tell: (name) => told.push(name), askToConfirm: async (dialog) => { said.dialogs.push(dialog); await said.whileAsking?.(); return said.answer; } });
  const start = () => commands(given, { platforms: { github: platform }, again, now: () => new Date(clock.at) });
  const run = start();
  await store.save(tasks);
  return {
    run, store, stand, writer, history, said, net, waiting, told, memory, close, minute,
    /** The app was closed and opened again: only what is on the disk is known. */
    restarted: () => { const fresh = start(); return (name, more = {}) => fresh[`taskSync.${name}`]({ project: PROJECT, id: TASK, ...more }); },
    call: (name, more = {}) => run[`taskSync.${name}`]({ project: PROJECT, id: TASK, ...more }),
    here: async (name, value) => store.save([written(await store.read(TASK), name, value)]),
    there: (name, value) => stand.change(TASK, { [name]: { read: value } }),
    field: async (name) => (await store.read(TASK)).fields[name],
    pick: ({ conflicts }, keeps) => conflicts.map(({ name, seen }) => ({ name, seen, ...keeps[name] })),
  };
}
