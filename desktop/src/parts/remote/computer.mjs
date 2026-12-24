import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';
import { pageOf } from '../../core/remote-paths.mjs';

/** A reading can make many calls, and they count for the person: a page that asks again and again is stopped. */
const SELDOM = { most: 5, within: 60_000 };

/** The last reading is kept here as it came, only in memory, and pages are opened from it: the window sends an id. */
export function commands({ project, delivery, remote, openListed }) {
  let shown = null;
  const read = limited(remote.read, SELDOM);
  return {
    'remote.ask': async (request) => {
      const folder = project.seen(request);
      const reading = await read(await delivery.read(folder));
      shown = { folder, reading };
      return plainAll(reading);
    },
    'remote.open': async (request) => openListed(shown && shown.folder === project.folder() ? pageOf(shown.reading, request?.id) : null),
  };
}
