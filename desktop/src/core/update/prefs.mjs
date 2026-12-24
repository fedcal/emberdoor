/**
 * The person's choices about updates, and the date of the newest manifest seen on each channel. Kept
 * apart from the other preferences. `store` reads and writes one document.
 */
import { CHANNELS } from './manifest.mjs';

export function createPrefs(store, first = 'stable') {
  let current = { enabled: true, channel: first, seen: {} };
  let loaded = null;
  const load = () => (loaded ??= store.read().then((kept) => {
    current = { enabled: kept?.enabled !== false, channel: CHANNELS.includes(kept?.channel) ? kept.channel : first, seen: kept?.seen ?? {} };
  }));
  const keep = async (next) => { current = { ...current, ...next }; await store.write(current); };
  return Object.freeze({ load, keep, get: () => current });
}
