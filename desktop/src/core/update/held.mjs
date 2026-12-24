/**
 * The package that was downloaded and verified, `{ path, file }`, or null. Something else may change it before the
 * person says yes, so it is compared again whenever it is about to be used. One that changed is dropped, and
 * `onChanged` says it. Between that comparison and the system's own there is still an instant.
 */
export function createHeld({ downloads, log, onChanged }) {
  let held = null;
  return Object.freeze({
    hold(next) { held = next; },
    async path() {
      const mine = held;
      if (!mine) return null;
      const good = await downloads.intact(mine.file);
      if (held !== mine) return null;
      if (good) return mine.path;
      held = null;
      await downloads.clear().catch(log);
      onChanged();
      return null;
    },
  });
}
