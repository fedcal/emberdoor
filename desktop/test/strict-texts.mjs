import { TEXTS, translator } from '../src/locales/index.mjs';

/**
 * The texts of the app, for tests: a key that does not exist, or a place in a text that nobody filled, is an error
 * and not something to look for on the page. There is no list of keys to keep.
 */
export function strictTranslator(language) {
  const t = translator(language);
  return (key, values) => {
    for (const [name, texts] of Object.entries(TEXTS)) if (!Object.hasOwn(texts, key)) throw new Error(`no text in ${name}: ${key}`);
    const said = t(key, values);
    const empty = /\{\w+\}/.exec(said);
    if (empty) throw new Error(`${key} was not given ${empty[0]}`);
    return said;
  };
}
