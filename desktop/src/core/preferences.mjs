/**
 * What a person can choose about the app, and only about the app. Each list starts with what holds when nobody
 * has chosen. Transparency and contrast follow the system or ask for less: no choice here takes away what a person has
 * asked the system for. Movement can also be turned on for this app alone, and only a person does that. A new language also needs its texts in src/locales/index.mjs.
 */
export const LANGUAGES = Object.freeze(['en', 'it']);
export const THEMES = Object.freeze(['system', 'light', 'dark']);
export const CHOICES = Object.freeze({
  language: LANGUAGES,
  theme: THEMES,
  density: Object.freeze(['comfortable', 'compact']),
  transparency: Object.freeze(['system', 'solid']),
  motion: Object.freeze(['system', 'on', 'none']),
  contrast: Object.freeze(['system', 'more']),
});

/** Whether things move in the app: what the person chose for it, or else what they asked the system for. */
export const isMoving = ({ motion }, less) => motion === 'on' || (motion !== 'none' && !less.motion);

const pick = (allowed, value, fallback) => (allowed.includes(value) ? value : fallback);
const each = (choose) => Object.fromEntries(Object.entries(CHOICES).map(([name, allowed]) => [name, choose(name, allowed)]));

/** The first choices: the language of the system, when the app speaks it. */
export const defaultPreferences = (locale) => ({ ...each((_, [first]) => first), language: pick(LANGUAGES, locale.toLowerCase().split(/[-_]/)[0], 'en') });

/** Only known choices; anything else stays as it was. */
export const cleanPreferences = (raw, base) => each((name, allowed) => pick(allowed, raw?.[name], base[name]));
