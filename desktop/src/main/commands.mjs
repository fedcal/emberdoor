/**
 * Everything the window can ask for: what the parts declare, and nothing else. None of them takes a path, an
 * address or a program name, and none of them can decide a promotion (`cycle.ask` opens a dialog; the person
 * answers it).
 *
 * Plain functions over injected services, so the whole list is tested without Electron.
 */
import path from 'node:path';
import { CommandError } from '../core/command-error.mjs';
import { limited } from '../core/limit.mjs';
import { joinOnce } from '../core/part.mjs';
import { NewerFormat } from '../services/records.mjs';

/** About the length of the request as text. */
const MAX_REQUEST = 64 * 1024;

/**
 * The project that is open. Only a dialog of the system can change it. It also knows whether the page shows the example in its
 * place: whoever reads the invented data opens it, so no page can show them without this being known here.
 */
function createProject(chooseFolder, onClosed = () => {}) {
  let folder = null;
  let shown = new AbortController();
  let example = false;
  const describe = () => (folder ? { name: path.basename(folder), path: folder } : null);
  const leave = () => { shown.abort(); shown = new AbortController(); example = false; };
  onClosed(leave);
  return Object.freeze({
    folder: () => folder,
    /** Raised when another project is opened or the window closes: long work about this one is for nobody then. */
    left: () => shown.signal,
    need() { if (!folder) throw new CommandError('no-project'); return folder; },
    /**
     * The folder, when it is the one that the page shows and names in `request.project`. The page hears of another
     * folder a moment after it was chosen: what it asks for until then is about the one before.
     */
    seen(request) {
      if (!folder) throw new CommandError('no-project');
      if (request?.project !== folder) throw new CommandError('other-project');
      return folder;
    },
    describe,
    /** Open from the moment it is asked for: a reading that ends late cannot open what was closed meanwhile. */
    async showExample(read) {
      const before = example;
      example = true;
      try { return await read(); } catch (error) { example = example && before; throw error; }
    },
    closeExample() { example = false; },
    /** What changes something in the project is made with this: under the example it is refused, whatever page asks and at any moment. */
    changing: (act) => async (...given) => { if (example) throw new CommandError('example-open'); return act(...given); },
    async choose() {
      const next = (await chooseFolder()) ?? folder;
      if (next !== folder) { folder = next; leave(); }
      if (folder) example = false;
      return describe();
    },
  });
}

/** A file of src, by a name made while the app runs: what a switch can leave out is asked for only when its switch is on. */
export const loadFile = (file) => import(new URL(`../${file}`, import.meta.url).href);

/**
 * `host` is what main.mjs gives to every part: the services, and the ways to the window and to the system. `join` makes more
 * services out of all that, for every part too: those of the tasks and the engine (wiring.mjs).
 */
export async function createCommands(parts, host, { load = loadFile, join = async () => ({}) } = {}) {
  // Only the approvals may hold it, so a mistake in the wiring stops the app instead of opening a way around.
  if ('decide' in host.cycle) throw new Error('the commands were given the function that decides');
  const openPage = limited(host.openPage);
  const project = createProject(limited(host.chooseFolder), host.onClosed);
  const given = Object.freeze({
    ...host,
    openPage,
    showFile: limited(host.showFile),
    project,
    // All that can change a project of a person, and nothing of it under the example. The doctor is here because it starts the
    // servers of others that are set up there, and what they do is not known to this app.
    openClaude: project.changing(limited(host.openClaude)),
    askToWrite: project.changing(limited(host.askToWrite)),
    askToConfirm: project.changing(limited(host.askToConfirm)),
    workbench: host.workbench && Object.freeze({ ...host.workbench, doctor: project.changing(host.workbench.doctor) }),
    plugins: host.plugins && Object.freeze({ ...host.plugins, change: project.changing(host.plugins.change) }),
    writer: host.writer && Object.freeze({ ...host.writer, write: project.changing(host.writer.write) }),
    /** Opens a page that is on a list of ours; the window sent only its name on that list. */
    async openListed(page) { if (!page) throw new CommandError('unexpected'); await openPage(page); },
  });
  const all = Object.freeze(joinOnce('service', [given, await join(given)]));
  const made = await Promise.all(parts.filter((part) => part.commands.length > 0).map(async (part) => {
    const own = await (await load(`parts/${part.id}/computer.mjs`)).commands(all);
    if (Object.keys(own).sort().join() !== part.commands.toSorted().join()) throw new Error(`the part ${part.id} does not do what it declares: ${Object.keys(own).join()}`);
    return own;
  }));
  return Object.freeze(joinOnce('command', made));
}

/**
 * A request is texts, numbers, lists and plain objects, and small. Each thing counts, also when it is there twice
 * and when it is an empty place in a list, so that nothing is long to look at.
 */
function isAcceptable(request) {
  let left = MAX_REQUEST;
  const look = (value) => {
    left -= typeof value === 'string' || Array.isArray(value) ? value.length + 1 : 1;
    if (left < 0) return false;
    if (typeof value !== 'object' || value === null) return true;
    if (Array.isArray(value)) return value.every(look);
    return Object.getPrototypeOf(value) === Object.prototype && Object.entries(value).flat().every(look);
  };
  return look(request);
}

/** Runs one command and always answers `{ ok, data }` or `{ ok, error }`; an unexpected error is logged, not shown. */
export async function answer(command, input, log) {
  try {
    if (!isAcceptable(input)) throw new CommandError('too-large');
    return { ok: true, data: await command(input) };
  } catch (error) {
    if (error instanceof CommandError) return { ok: false, error: error.message };
    if (error instanceof NewerFormat) return { ok: false, error: 'newer' };
    log(error);
    return { ok: false, error: 'unexpected' };
  }
}
