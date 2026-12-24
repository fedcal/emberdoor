import en from './en.mjs';
import it from './it.mjs';

const LOCALES = { en, it };

/** `t(key, values)`: the text of a key, with `{name}` replaced. A missing key shows itself, so a test can find it. */
export function translator(language) {
  const messages = LOCALES[language] ?? en;
  return (key, values = {}) => (messages[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
}
