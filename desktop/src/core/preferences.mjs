/** What a person can choose about the app. A new language also needs its texts in src/locales/index.mjs. */
export const LANGUAGES = Object.freeze(['en', 'it']);
export const THEMES = Object.freeze(['system', 'light', 'dark']);

const pick = (allowed, value, fallback) => (allowed.includes(value) ? value : fallback);

/** The first choices: the language of the system, when the app speaks it. */
export const defaultPreferences = (locale) => ({ language: pick(LANGUAGES, locale.toLowerCase().split(/[-_]/)[0], 'en'), theme: 'system' });

/** Only known choices; anything else stays as it was. */
export const cleanPreferences = (raw, base) => ({ language: pick(LANGUAGES, raw?.language, base.language), theme: pick(THEMES, raw?.theme, base.theme) });
