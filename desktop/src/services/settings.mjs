/** What the person chose about the app (src/core/preferences.mjs). What cannot be read falls back to the system's, and is not touched until the person chooses. */
import { cleanPreferences, defaultPreferences } from '../core/preferences.mjs';
import { createRecords, losesFrom } from './records.mjs';

export function createSettings(store, systemLocale) {
  // Format 1 was `{ language, theme }` alone; format 2 had those two in `value`. What is missing takes its first choice.
  const records = createRecords(store, { collection: 'settings', format: 3, migrations: { 1: (old) => ({ value: old }), 2: (old) => old }, isWhole: (value) => !losesFrom(value, defaultPreferences(systemLocale)) });
  let current = defaultPreferences(systemLocale);
  return {
    get: () => current,
    async load() { current = cleanPreferences((await records.load()).value, current); return current; },
    /** Written first: when the disk refuses, or the file is from a newer app, nothing has changed. */
    async change(raw) {
      const next = cleanPreferences(raw, current);
      await records.save(undefined, next);
      current = next;
      return next;
    },
  };
}
