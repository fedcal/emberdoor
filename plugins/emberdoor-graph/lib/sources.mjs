/**
 * Documents that came from outside the project: `<state folder>/sources/`. They can hold what nobody meant to share
 * (a letter, a transcript, the tables of a database), so git ignores them and the graph holds their name and kind only:
 *
 *  - `.gitignore`, written with the folder, hides everything but itself and `sources.json`;
 *  - `sources.json` lists the file names. It is tracked, so a clone, which has no document, gives the same graph;
 *  - `addresses.json` says where each document came from, and is hidden with them.
 *
 * To let them in, a person sets `graph.sources` to "tracked" in their own settings and deletes that `.gitignore`. Then
 * they are ordinary files of the tree, and the node of one carries the address it was fetched from. A project cannot
 * do it for them: with no such setting the ignore file is written again before the next document is kept.
 */
import fs from 'node:fs';
import path from 'node:path';
import { STATE_DIRS } from './names.mjs';
import { hasState, stateBase, stateName } from './state-folders.mjs';
import { readInside, safeWrite } from './safe-write.mjs';
import { CouldNotMeasure } from './scope.mjs';
import { readLayers } from './layers.mjs';
import { redact } from './redact.mjs';
import { IGNORE_FILE, IGNORE_TEXT, LIST } from './kept-out.mjs';

const ADDRESSES = 'addresses.json';
/** The pattern of `sourceUrl` in graph.v1. */
const ADDRESS = /^https?:\/\/[^/?#@\s]+(?:[/?][^#\s]*)?$/;
const NAME = /^[a-z0-9][a-z0-9._-]{0,150}$/;
/** A checkout wrote the list, and each name in it becomes a node. */
const MAX_LISTED = 5000;

const isIn = (file) => (rel) => STATE_DIRS.some((d) => rel === `${d}/sources/${file}`);
export const isSourceList = isIn(LIST);
export const isAddressList = isIn(ADDRESSES);

const entries = (text) => { let raw; try { raw = JSON.parse(text); } catch { return []; } return (Array.isArray(raw?.sources) ? raw.sources : []).filter((s) => typeof s?.file === 'string' && NAME.test(s.file)); };
/** Path of the tree to address, from the text of the list. What is not well formed is left out. */
export function sourceMap(rel, text) {
  const good = entries(text).filter((s) => typeof s.url === 'string' && s.url.length <= 2000 && ADDRESS.test(s.url));
  return new Map(good.map((s) => [`${path.posix.dirname(rel)}/${s.file}`, s.url]));
}
/** The paths the list names, whether the document is here or not. */
export const listedSources = (rel, text) => [...new Set(entries(text).slice(0, MAX_LISTED).filter((s) => !redact(s.file).redacted).map((s) => `${path.posix.dirname(rel)}/${s.file}`))];

/** A file name from any text: lower case letters, digits, `-`. */
export const slug = (text) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/, '') || 'document';

const ignoreText = (root) => { const file = path.join(stateBase(root), 'sources', IGNORE_FILE); return fs.existsSync(file) ? readInside(root, file) ?? '' : null; };

/** Refuses before anything is sent, when the result would have no place to go. */
export function needsState(root) {
  if (!hasState(root)) throw new CouldNotMeasure('this project has no state folder to keep the document in; run `emberdoor init` first');
  const text = ignoreText(root);
  if (text !== null && text !== IGNORE_TEXT) throw new CouldNotMeasure(`nothing was sent: ${stateName(root)}/sources/${IGNORE_FILE} is not the one this plugin writes, so whether git would take the document is unknown. Move it away first`);
}

/** Writes a document and where it came from. The same name is replaced. Returns what to tell the person. */
export function saveSource(root, file, data, { url, seam }) {
  needsState(root);
  if (!NAME.test(file)) throw new CouldNotMeasure('that name cannot be a file name here');
  const dir = path.join(stateBase(root), 'sources');
  const wanted = readLayers(root, seam).own('graph.sources') === 'tracked';
  if (!wanted && ignoreText(root) === null) safeWrite(root, path.join(dir, IGNORE_FILE), IGNORE_TEXT);
  const hidden = ignoreText(root) !== null;
  const list = (name, entry) => {
    const before = entries(readInside(root, path.join(dir, name)) ?? '').filter((s) => s.file !== file).map((s) => (typeof s.url === 'string' ? { file: s.file, url: s.url } : { file: s.file }));
    safeWrite(root, path.join(dir, name), `${JSON.stringify({ sources: [...before, ...(entry ? [entry] : [])].sort((a, b) => (a.file < b.file ? -1 : 1)) }, null, 2)}\n`);
  };
  safeWrite(root, path.join(dir, file), data);
  list(LIST, { file });
  if (url !== undefined || fs.existsSync(path.join(dir, ADDRESSES))) list(ADDRESSES, url === undefined ? null : { file, url });
  const at = `${stateName(root)}/sources/`;
  const why = !hidden ? 'git and the graph see it, with its headings and address'
    : `git does not take it, and the graph holds its name only${wanted ? `, until you also delete ${at}${IGNORE_FILE}` : ''}`;
  return `kept ${at}${file}: ${why}. It stays until you delete it and its line in ${at}${LIST}`;
}
