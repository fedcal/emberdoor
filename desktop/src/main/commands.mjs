/**
 * Everything the window can ask for: what the parts declare, and nothing else. None of them takes a path, an
 * address or a program name, and none of them can decide a promotion (`cycle.ask` opens a dialog; the person
 * answers it).
 *
 * Plain functions over injected services, so the whole list is tested without Electron.
 */
import path from 'node:path';
import { CommandError } from '../core/command-error.mjs';
import { joinOnce } from '../core/part.mjs';
import { NewerFormat } from '../services/records.mjs';

const MAX_REQUEST = 64 * 1024;

/** The project that is open. Only a dialog of the system can change it. */
function createProject(chooseFolder) {
  let folder = null;
  const describe = () => (folder ? { name: path.basename(folder), path: folder } : null);
  return Object.freeze({
    folder: () => folder,
    need() { if (!folder) throw new CommandError('no-project'); return folder; },
    describe,
    async choose() { folder = (await chooseFolder()) ?? folder; return describe(); },
  });
}

const loadComputer = (id) => import(new URL(`../parts/${id}/computer.mjs`, import.meta.url).href);

/** `host` is what main.mjs gives to every part: the services, and the ways to the window and to the system. */
export async function createCommands(parts, host, load = loadComputer) {
  // Only the approvals may hold it, so a mistake in the wiring stops the app instead of opening a way around.
  if ('decide' in host.cycle) throw new Error('the commands were given the function that decides');
  const given = Object.freeze({
    ...host,
    project: createProject(host.chooseFolder),
    /** Opens a page that is on a list of ours; the window sent only its name on that list. */
    async openListed(page) { if (!page) throw new CommandError('unexpected'); await host.openPage(page); },
  });
  const made = await Promise.all(parts.filter((part) => part.commands.length > 0).map(async (part) => {
    const own = await (await load(part.id)).commands(given);
    if (Object.keys(own).sort().join() !== part.commands.toSorted().join()) throw new Error(`the part ${part.id} does not do what it declares: ${Object.keys(own).join()}`);
    return own;
  }));
  return Object.freeze(joinOnce('command', made));
}

/** Runs one command and always answers `{ ok, data }` or `{ ok, error }`; an unexpected error is logged, not shown. */
export async function answer(command, input, log) {
  try {
    if (input !== undefined && JSON.stringify(input).length > MAX_REQUEST) throw new CommandError('too-large');
    return { ok: true, data: await command(input) };
  } catch (error) {
    if (error instanceof CommandError) return { ok: false, error: error.message };
    if (error instanceof NewerFormat) return { ok: false, error: 'newer' };
    log(error);
    return { ok: false, error: 'unexpected' };
  }
}
