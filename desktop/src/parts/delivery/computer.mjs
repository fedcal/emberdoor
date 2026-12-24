import { addressIn } from '../../core/delivery-file.mjs';
import { plainAll } from '../../core/plain.mjs';

/** An address is opened as it was when it was shown, and only for the project it was shown for. */
export function commands({ project, delivery, openListed }) {
  let shown = null;
  return {
    'delivery.read': async () => {
      const folder = project.need();
      const facts = await delivery.read(folder);
      shown = { folder, facts };
      return plainAll(facts);
    },
    'delivery.open': async (request) => openListed(shown && shown.folder === project.folder() ? addressIn(shown.facts, request?.id) : null),
  };
}
