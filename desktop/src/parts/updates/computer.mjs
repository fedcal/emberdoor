import { assembleUpdater, startClock } from '../../computer/update/assemble.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { createRecords } from '../../services/records.mjs';

/** A choice that was made and cannot be read is not taken for a yes: then the app asks nobody until it is made again. */
const UNREADABLE = Object.freeze({ enabled: false });

export function createUpdateStore(dataStore) {
  const [choices, name] = ['updates', 'update-name'].map((collection) => createRecords(dataStore, { collection, format: 1 }));
  return {
    choices: {
      async read() { const { state, value } = await choices.load(); return state === 'absent' ? null : (state === 'found' && value) || UNREADABLE; },
      write: (value) => choices.save(undefined, value),
    },
    name: { read: async () => (await name.load()).value, write: (value) => name.save(undefined, value) },
  };
}

const AGAIN_MS = 30_000;

/** What the window may ask. The addresses come from our own file: it sends none. */
export function updateCommands(ready, { openPage, showFile, now = () => performance.now() }) {
  let last = -Infinity;
  /** A check that is going on is enough, and after one the answer holds for a while: a page cannot keep the app asking. */
  const look = ({ updater }) => {
    const working = ['checking', 'downloading'].includes(updater.state().phase);
    if (working) return;
    if (now() - last < AGAIN_MS) throw new CommandError('just-checked');
    last = now();
    updater.check({ manual: true });
  };
  const state = async () => {
    const { updater, config } = await ready();
    const [feed, downloads] = [config.feedBase, config.downloadBase].map((address) => new URL(address).hostname);
    // A build that downloads nothing names no place a file would come from.
    return { ...updater.state(), asks: config.install === 'notice' ? { feed } : { feed, downloads } };
  };
  return {
    'updates.read': state,
    /** Answers at once: each step is told as it comes. */
    'updates.check': async () => { look(await ready()); return state(); },
    'updates.settings': limited(async (input) => { await (await ready()).updater.change({ enabled: input?.enabled, channel: input?.channel }); return state(); }),
    'updates.restart': async (input) => (await ready()).updater.restart({ unsaved: input?.unsaved !== false }),
    'updates.show': async () => { const file = await (await ready()).updater.file(); if (file) await showFile(file); },
    'updates.page': async () => openPage((await ready()).config.page),
  };
}

/** The updater is made, and its clock started, by the first question, which the window asks as it opens. */
export function commands({ electron, source, checking, dataStore, isWorking, tell, openPage, showFile, organisationPath }) {
  let made = null;
  const make = async () => {
    const all = await assembleUpdater({ electron, source, store: createUpdateStore(dataStore), busy: () => isWorking('updates.restart'), changed: () => tell('updates'), organisationPath });
    startClock(all, { checking });
    return all;
  };
  // One that could not be made is tried again the next time.
  const ready = () => (made ??= make().catch((error) => { made = null; throw error; }));
  return updateCommands(ready, { openPage, showFile });
}
