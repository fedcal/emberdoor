/**
 * Documents that came from outside the project: `<state folder>/sources/`, with `sources.json` beside them, which
 * says where each came from. They are ordinary files of the tree, so the graph stays a function of the tree; the
 * node of such a file carries the address it was fetched from.
 */
import path from 'node:path';
import { STATE_DIRS } from './names.mjs';
import { hasState, stateBase, stateName } from './state-folders.mjs';
import { readInside, safeWrite } from './safe-write.mjs';
import { CouldNotMeasure } from './scope.mjs';

const LIST = 'sources.json';
/** The pattern of `sourceUrl` in graph.v1. */
const ADDRESS = /^https?:\/\/[^/?#@\s]+(?:[/?][^#\s]*)?$/;
const NAME = /^[a-z0-9][a-z0-9._-]{0,150}$/;

export const isSourceList = (rel) => STATE_DIRS.some((d) => rel === `${d}/sources/${LIST}`);

/** Path of the tree to address, from the text of the list. What is not well formed is left out: a checkout wrote it. */
export function sourceMap(rel, text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return new Map(); }
  const list = Array.isArray(raw?.sources) ? raw.sources : [];
  const good = list.filter((s) => typeof s?.file === 'string' && NAME.test(s.file) && typeof s.url === 'string' && s.url.length <= 2000 && ADDRESS.test(s.url));
  return new Map(good.map((s) => [`${path.posix.dirname(rel)}/${s.file}`, s.url]));
}

/** A file name from any text: lower case letters, digits, `-`. */
export const slug = (text) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/, '') || 'document';

/** Refuses before anything is sent, when the result would have no place to go. */
export function needsState(root) {
  if (!hasState(root)) throw new CouldNotMeasure('this project has no state folder to keep the document in; run `emberdoor init` first');
}

/** Writes a document and its address. The same name is replaced. Returns the path to show. */
export function saveSource(root, file, data, url) {
  const dir = path.join(stateBase(root), 'sources');
  if (!NAME.test(file)) throw new CouldNotMeasure('that name cannot be a file name here');
  safeWrite(root, path.join(dir, file), data);
  if (url !== undefined) {
    const before = [...sourceMap(`x/${LIST}`, readInside(root, path.join(dir, LIST)) ?? '')].map(([p, u]) => ({ file: path.posix.basename(p), url: u }));
    const sources = [...before.filter((s) => s.file !== file), { file, url }].sort((a, b) => (a.file < b.file ? -1 : 1));
    safeWrite(root, path.join(dir, LIST), `${JSON.stringify({ sources }, null, 2)}\n`);
  }
  return `${stateName(root)}/sources/${file}`;
}
