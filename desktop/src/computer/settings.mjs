import { readJson, writeJson } from './files.mjs';

export const LANGUAGES = Object.freeze(['en', 'it']);
export const THEMES = Object.freeze(['system', 'light', 'dark']);

const pick = (allowed, value, fallback) => (allowed.includes(value) ? value : fallback);

/** Language and theme, the only two preferences. Anything unreadable falls back to the system's. */
export function createSettings(file, systemLocale) {
  const defaults = { language: systemLocale.toLowerCase().startsWith('it') ? 'it' : 'en', theme: 'system' };
  let current = defaults;
  const clean = (raw, base) => ({ language: pick(LANGUAGES, raw?.language, base.language), theme: pick(THEMES, raw?.theme, base.theme) });

  return {
    get: () => current,
    async load() { current = clean(await readJson(file), defaults); return current; },
    /** Written first: when the disk refuses, nothing has changed. */
    async change(raw) {
      const next = clean(raw, current);
      await writeJson(file, next);
      current = next;
      return next;
    },
  };
}
