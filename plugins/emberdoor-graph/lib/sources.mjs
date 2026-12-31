/**
 * Documents that came from outside the project: `<state folder>/sources/`. They can hold what nobody meant to share
 * (a letter, a transcript, the tables of a database), so git ignores them and the graph holds a neutral name and the kind only:
 *
 *  - `.gitignore`, written with the folder, hides everything but itself and `sources.json`;
 *  - `sources.json` lists the file names, each a kind and a random number. It is tracked, so a clone, which has no document, gives the same graph;
 *  - `addresses.json` holds the real name of each document and where it came from, and is hidden with them.
 *
 * To let them in, a person sets `graph.sources` to "tracked" in their own settings and deletes that `.gitignore`. Then
 * they are ordinary files of the tree, and the node of one carries the address it was fetched from. A project cannot
 * do it for them: with no such setting the ignore file is written again before the next document is kept.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { STATE_DIRS } from './names.mjs';
import { hasState, stateBase, stateName } from './state-folders.mjs';
import { readInside, safeWrite } from './safe-write.mjs';
import { CouldNotMeasure } from './scope.mjs';
import { readLayers } from './layers.mjs';
import { redact } from './redact.mjs';
import { trackedIn } from './git-keeps.mjs';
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

const ignoreText = (root) => { const file = path.join(stateBase(root), 'sources', IGNORE_FILE); return fs.existsSync(file) ? readInside(root, file) ?? '' : null; };
const letIn = (root, seam) => readLayers(root, seam).own('graph.sources') === 'tracked';
/** Does git leave the documents out, now or once saveSource() has written the ignore file? */
const isHidden = (root, seam) => !letIn(root, seam) || ignoreText(root) !== null;

/** Refuses before anything is sent, when the result would have no place to go or git would take what it should not. */
export function needsState(root, seam) {
  if (!hasState(root)) throw new CouldNotMeasure('this project has no state folder to keep the document in; run `emberdoor init` first');
  const text = ignoreText(root);
  const at = `${stateName(root)}/sources/`;
  if (text !== null && text !== IGNORE_TEXT) throw new CouldNotMeasure(`nothing was sent: ${at}${IGNORE_FILE} is not the one this plugin writes, so whether git would take the document is unknown. Move it away first`);
  if (!isHidden(root, seam)) return;
  const taken = trackedIn(root, at).filter((f) => ![IGNORE_FILE, LIST].includes(path.posix.basename(f)));
  if (taken.length) throw new CouldNotMeasure(`nothing was sent: git already tracks ${taken.length} file(s) in ${at}, and an ignore file does not cover those, so the next commit could hold names and texts. Run git rm --cached on them, or let the documents in with "sources": "tracked" in your own settings`);
}

/** How many documents are kept here. */
export function keptCount(root) {
  try { return fs.readdirSync(path.join(stateBase(root), 'sources')).filter((f) => ![IGNORE_FILE, LIST, ADDRESSES].includes(f)).length; } catch { return 0; }
}

/**
 * Writes a document, and returns what to tell the person. Its file is called after its kind and a random number: a
 * name can say who and what, and the list of files is in git and in the graph. The real name goes beside the address, in
 * the list that git ignores. What came from the same place replaces the earlier one, unless `apart` says it may differ.
 */
export function saveSource(root, { kind, ext, name, url, apart = false, seam }, data) {
  needsState(root, seam);
  const dir = path.join(stateBase(root), 'sources');
  if (!letIn(root, seam) && ignoreText(root) === null) safeWrite(root, path.join(dir, IGNORE_FILE), IGNORE_TEXT);
  const real = redact(name).text;
  const listed = (list) => entries(readInside(root, path.join(dir, list)) ?? '');
  const before = apart ? undefined : listed(ADDRESSES).find((s) => s.name === real && s.file.startsWith(`${kind}-`) && s.file.endsWith(`.${ext}`));
  const file = before?.file ?? `${kind}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const put = (list, keys, entry) => {
    const rest = listed(list).filter((s) => s.file !== file).map((s) => Object.fromEntries(keys.filter((k) => typeof s[k] === 'string').map((k) => [k, s[k]])));
    safeWrite(root, path.join(dir, list), `${JSON.stringify({ sources: [...rest, entry].sort((a, b) => (a.file < b.file ? -1 : 1)) }, null, 2)}\n`);
  };
  put(ADDRESSES, ['file', 'name', 'url'], { file, name: real, ...(url === undefined ? {} : { url }) });
  safeWrite(root, path.join(dir, file), data);
  put(LIST, ['file'], { file });
  const at = `${stateName(root)}/sources/`;
  const why = !isHidden(root, seam) ? 'git and the graph see it, with its headings, its real name and its address'
    : `git does not take it, and the graph holds this name only${letIn(root, seam) ? `, until you also delete ${at}${IGNORE_FILE}` : ''}`;
  return `kept ${at}${file}: ${why}. Its real name is in ${at}${ADDRESSES}. It stays until you delete it and its lines in ${ADDRESSES} and ${LIST}`;
}
