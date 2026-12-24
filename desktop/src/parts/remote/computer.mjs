import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';
import { pageOf } from '../../core/remote-paths.mjs';

/** A reading can make many calls, and they count for the person: a page that asks again and again is stopped. */
const SELDOM = { most: 5, within: 60_000 };
/** Nothing was asked: the project's own file did not say what to ask about. The page knows the file and says why. */
const NO_FILE = Object.freeze({ platform: null, repository: null, asked: null, at: null, state: 'no-file', ended: null, until: null, versions: null, release: null, environments: [], waiting: null });

/** The last reading is kept here as it came, only in memory, and pages are opened from it: the window sends an id. */
export function commands({ project, delivery, remote, openListed }) {
  let shown = null;
  const read = limited(remote.read, SELDOM);
  return {
    'remote.ask': async (request) => {
      const folder = project.seen(request);
      const signal = project.left();
      const { state, repository, environments } = await delivery.read(folder);
      if (state !== 'found') return { ...NO_FILE };
      const reading = await read({ folder, repository, environments, signal });
      if (signal.aborted) throw new CommandError('other-project');
      shown = { folder, reading };
      return plainAll(reading);
    },
    'remote.open': async (request) => openListed(shown && shown.folder === project.folder() ? pageOf(shown.reading, request?.id) : null),
  };
}
