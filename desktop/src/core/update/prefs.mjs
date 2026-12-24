/**
 * The person's choices about updates, and the date of the newest manifest seen on each channel. Kept
 * apart from the other preferences. Only a person who never chose, or chose yes, is taken for a yes. `store` reads and writes one document.
 */
import { CHANNELS } from './manifest.mjs';

export function createPrefs(store, first = 'stable') {
  let current = { enabled: true, channel: first, seen: {} };
  let loaded = null;
  /** Only dates: with anything else no list would ever look old. */
  const datesOf = (seen) => Object.fromEntries(CHANNELS.map((channel) => [channel, seen?.[channel]]).filter(([, date]) => typeof date === 'string' && !Number.isNaN(Date.parse(date))));
  const load = () => (loaded ??= store.read().then((kept) => {
    current = { enabled: !kept || kept.enabled === true, channel: CHANNELS.includes(kept?.channel) ? kept.channel : first, seen: datesOf(kept?.seen) };
  }));
  const keep = async (next) => { current = { ...current, ...next }; await store.write(current); };
  return Object.freeze({ load, keep, get: () => current });
}
