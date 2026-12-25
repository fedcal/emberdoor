/**
 * The lists that the tests share, split by part: `<part>.mjs` here, and `app.mjs` for what was there before the
 * switches. A file says `export default { writers, deciders, answers }`, each one optional: the files of src that
 * write on the disk, those that call the function that decides, and what a command answers when a screen is drawn.
 */
import { readdirSync } from 'node:fs';
import { joinOnce } from '../../src/core/part.mjs';

const names = readdirSync(new URL('./', import.meta.url)).filter((name) => name.endsWith('.mjs') && name !== 'index.mjs').sort();
const files = await Promise.all(names.map(async (name) => (await import(new URL(name, import.meta.url).href)).default));

export const OWNERS = Object.freeze(names.map((name) => name.slice(0, -'.mjs'.length)));
export const WRITERS = Object.freeze(files.flatMap(({ writers = [] }) => writers).sort());
export const DECIDERS = Object.freeze(files.flatMap(({ deciders = [] }) => deciders).sort());
export const ANSWERS = Object.freeze(joinOnce('answer', files.map(({ answers = {} }) => answers)));
