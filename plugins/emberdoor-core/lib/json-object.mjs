/**
 * Read a JSON file that somebody else owns, before writing it or relying on it. "Not there" and
 * "there, but not readable" are different answers: treating the second as the first replaces a
 * person's file with a new one. Node standard library only; reads, never writes.
 */
import { readPlain } from './safe-write.mjs';

/** The file is there and is not a readable JSON object; the message names it. */
export class NotAnObject extends Error {}

/** The object in `file`, or null when there is no such file. Throws NotAnObject for anything else. */
export function readObject(file) {
  let text;
  try { text = readPlain(file); } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw new NotAnObject(`cannot read ${file} (${err.code})`);
  }
  let value;
  try { value = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new NotAnObject(`${file} is not valid JSON`); }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new NotAnObject(`${file} is not a JSON object`);
  return value;
}
