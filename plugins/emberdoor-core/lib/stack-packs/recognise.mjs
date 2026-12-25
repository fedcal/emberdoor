/**
 * Where a repository holds a stack (ROADMAP M104). Node standard library only.
 *
 *   detectProblem(detect)              why a `detect` block cannot be used, or null.
 *   stackFolders(root, files)          [{ dir, stacks: [{ id, file }] }]: the folders with a marker file.
 *   recognise(detect, root, files, folders)   { found: [{ dir, file, why }], unread: [reason] }.
 *
 * `detect` is { stacks: [id], evidence?: [spec] }. The ids are those of data/stacks.json, which holds the
 * only list of marker files; `evidence` narrows it, for a framework that shares the marker of its
 * language, and is asked in the folder of the marker.
 */

import path from 'node:path';

import { stackFinder } from '../inventory/stack-seam.mjs';
import { loadStacks } from '../stack-data.mjs';
import { evidenceFor, evidenceProblem, isPresent } from './evidence.mjs';

/** Folders below the top that are looked at: further down a manifest is rarely a project of its own. */
const MAX_DEPTH = 2;

export function detectProblem(detect) {
  if (!Array.isArray(detect?.stacks) || !detect.stacks.length) return 'detect names no stack';
  const known = loadStacks().stacks.map((s) => s.id);
  const unknown = detect.stacks.find((id) => !known.includes(id));
  if (unknown !== undefined) return `"${unknown}" is not a stack of data/stacks.json`;
  return (detect.evidence ?? []).map(evidenceProblem).find(Boolean) ?? null;
}

const join = (dir, name) => (dir ? `${dir}/${name}` : name);
const depth = (dir) => (dir ? dir.split('/').length : 0);

function namesByFolder(files) {
  const folders = new Map();
  for (const rel of files) {
    const at = rel.lastIndexOf('/');
    const dir = at < 0 ? '' : rel.slice(0, at);
    if (depth(dir) > MAX_DEPTH) continue;
    if (!folders.has(dir)) folders.set(dir, []);
    folders.get(dir).push(rel.slice(at + 1));
  }
  return folders;
}

export function stackFolders(root, files) {
  const stacksOf = stackFinder();
  const nameOf = (marker, names) => (marker.startsWith('*.') ? names.find((n) => n.endsWith(marker.slice(1))) : marker);
  return [...namesByFolder(files)].flatMap(([dir, listed]) => {
    if (!stacksOf(listed).length) return [];
    // Git also lists a file that was deleted and not committed, and a link: neither is evidence.
    const names = listed.filter((name) => isPresent(root, join(dir, name)));
    const stacks = stacksOf(names).map(({ id, marker }) => ({ id, file: join(dir, nameOf(marker, names)) }));
    return stacks.length ? [{ dir, stacks }] : [];
  }).sort((a, b) => depth(a.dir) - depth(b.dir) || (a.dir < b.dir ? -1 : 1));
}

function narrowed(evidence, dir, root, files) {
  const inside = dir ? files.filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1)) : files;
  const { found, unread } = evidenceFor(evidence, path.join(root, dir), inside);
  return { found: found.map((e) => ({ ...e, dir, file: join(dir, e.file) })), unread: unread.map((u) => join(dir, u)) };
}

export function recognise(detect, root, files, folders) {
  const answers = folders.flatMap(({ dir, stacks }) => {
    const marks = stacks.filter((s) => detect.stacks.includes(s.id));
    if (!marks.length) return [];
    if (!detect.evidence) return [{ found: marks.map(({ file }) => ({ dir, file, why: 'the file is there' })), unread: [] }];
    return [narrowed(detect.evidence, dir, root, files)];
  });
  return { found: answers.flatMap((a) => a.found), unread: answers.flatMap((a) => a.unread) };
}
