/** Every text of the app: the shared ones of this folder, and those of each part. */
import { NAMES } from '../core/identity.mjs';
import { joinOnce } from '../core/part.mjs';
import { PARTS } from '../parts/index.mjs';
import en from './en.mjs';
import it from './it.mjs';

const together = (language, shared) => Object.freeze(joinOnce('text', [shared, ...PARTS.map(({ words }) => words[language])]));
export const TEXTS = Object.freeze({ en: together('en', en), it: together('it', it) });

/** `t(key, values)`: the text of a key, with `{name}` replaced by a value or by one of our names. A missing key shows itself, so a test can find it. */
export function translator(language) {
  const messages = TEXTS[language] ?? TEXTS.en;
  return (key, values = {}) => (messages[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? NAMES[name] ?? all));
}

/** What a language calls itself, so that it can be found by who reads only that one. */
export const languageName = (language) => TEXTS[language]?.['language.name'] ?? language;
