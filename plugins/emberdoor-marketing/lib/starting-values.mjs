// The numbers the checks start from, with their origin: data/starting-values.json. None is written in code.
import fs from 'node:fs';

const { values } = JSON.parse(fs.readFileSync(new URL('../data/starting-values.json', import.meta.url), 'utf8'));

/** One starting value. A name the data does not hold is a mistake of the caller, never a silent `undefined`. */
export function startingValue(name) {
  if (!Object.hasOwn(values, name) || !Number.isFinite(values[name].value)) throw new Error(`data/starting-values.json has no number for "${name}"`);
  return values[name].value;
}
