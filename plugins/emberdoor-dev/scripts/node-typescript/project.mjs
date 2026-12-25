/**
 * Reading a Node.js project, for the checks of the node-typescript pack. Node standard library only.
 *
 *   readText(file)          { text }, { missing: true } or { problem }.
 *   readJson(file)          the same with { doc }.
 *   parseJsonc(text)        JSON with comments and trailing commas, as tsconfig.json allows. Throws.
 *   lineOf(text, key)       the line where "key": first stands, comments left out; undefined when absent.
 *   upwards(dir)            dir and its parents up to the repository's top; dir alone outside a repository.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 2 * 1024 * 1024;

export function readText(file) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return { problem: `${path.basename(file)} is not a regular file` };
    if (st.size > MAX_BYTES) return { problem: `${path.basename(file)} is larger than 2 MB` };
    return { text: fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '') };
  } catch (e) {
    return ['ENOENT', 'ENOTDIR'].includes(e.code) ? { missing: true } : { problem: `${path.basename(file)} cannot be read (${e.code ?? 'error'})` };
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function parsed(file, parse) {
  const { text, ...gap } = readText(file);
  if (text === undefined) return gap;
  try {
    const doc = parse(text);
    return isObject(doc) ? { doc, text } : { problem: `${path.basename(file)} does not hold a JSON object` };
  } catch { return { problem: `${path.basename(file)} is not valid JSON` }; }
}

export const readJson = (file) => parsed(file, JSON.parse);
export const readJsonc = (file) => parsed(file, parseJsonc);

/** Strings, comments and trailing commas, whichever starts first. A comment becomes spaces, so lines keep their number.
 *  A string or a block comment that never ends is taken to the end of the text in one step, and left as it is.
 *  Between a comma and its bracket each comment can be read in one way only, so the time grows with the text. */
const TOKEN = /"(?:[^"\\]|\\.)*"?|\/\/[^\n]*|\/\*(?:[\s\S]*?\*\/|[\s\S]*$)|,(?=(?:\s|\/\/[^\n]*(?:\n|$)|\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/)*[}\]])/g;
const kept = (t) => t[0] === '"' || (t.startsWith('/*') && !/^\/\*[\s\S]*\*\/$/.test(t));
const plain = (text) => text.replace(TOKEN, (t) => (kept(t) ? t : t.replace(/[^\n]/g, ' ')));

export const parseJsonc = (text) => JSON.parse(plain(text));

export function lineOf(text, key) {
  const at = plain(text).search(new RegExp(`"${key}"\\s*:`));
  return at === -1 ? undefined : text.slice(0, at).split('\n').length;
}

export function upwards(dir) {
  const all = [dir];
  while (path.dirname(all[all.length - 1]) !== all[all.length - 1]) all.push(path.dirname(all[all.length - 1]));
  const top = all.findIndex((d) => fs.existsSync(path.join(d, '.git')));
  return top === -1 ? [dir] : all.slice(0, top + 1);
}
