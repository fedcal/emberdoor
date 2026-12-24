/**
 * What a project's files say about it (ROADMAP M104). Node standard library only.
 *
 *   projectFiles(root)                 { files, problems }: the files of this project, not of what it installed.
 *   matching(glob, root, files)        the files a glob names that are there now.
 *   evidenceFor(specs, root, files)    the specs that hold. { found: [{ file, why }], unread: [reason] }.
 *   holds(needs, root, files)          'yes', 'no', or 'unknown' when only an unreadable file could tell.
 *
 * The specs are the in-process check kinds of lib/check-kinds.mjs. The list of files is the kernel's
 * (lib/inventory/files.mjs): git's in a git repository, the kernel's walker elsewhere. Installed packages,
 * build output and hidden directories are left out, so another project's manifest is never taken for this
 * one's. A list that cannot be made whole throws CouldNotMeasure.
 */

import fs from 'node:fs';
import path from 'node:path';

import { globToRegExp, runInProcess, specProblem } from '../check-kinds.mjs';
import { clean, isSkipped } from '../eol/files.mjs';
import { listFiles } from '../inventory/files.mjs';

const MAX_FILES_PER_SPEC = 5;

/** Why a spec cannot be asked here, or null. Unlike a check, its target may be a glob for every kind. */
export function evidenceProblem(spec) {
  const target = spec?.target ?? '';
  const problem = specProblem({ kind: 'glob', target }) ?? specProblem(/[*?{]/.test(target) ? { ...spec, target: 'any-file' } : spec);
  if (problem) return problem;
  try { globToRegExp(target); return null; } catch { return `the glob ${target} cannot be read: braces hold plain words, separated by commas`; }
}

const isOwn = (rel) => !rel.split('/').slice(0, -1).some(isSkipped);

export function projectFiles(root) {
  const { files, unreadable } = listFiles(root);
  return {
    files: files.filter((f) => f.kind === 'file' && isOwn(f.path)).map((f) => f.path),
    problems: unreadable.filter((u) => isOwn(`${u.path}/`)).map((u) => clean(`${u.path}: ${u.reason}`, 300)),
  };
}

/** A regular file that is on disk now. A link is not followed. */
export function isPresent(root, rel) {
  try { return fs.lstatSync(path.join(root, ...rel.split('/'))).isFile(); } catch { return false; }
}

export function matching(glob, root, files) {
  const wanted = globToRegExp(glob);
  return files.filter((f) => wanted.test(f) && isPresent(root, f));
}

function why(spec) {
  if (spec.kind === 'glob') return 'the file is there';
  if (spec.kind === 'regex') return 'it holds the text looked for';
  return spec.equals === undefined ? `it has ${spec.path}` : `${spec.path} is ${JSON.stringify(spec.equals)}`;
}

function ask(spec, root, files) {
  const named = matching(spec.target, root, files);
  if (spec.kind === 'glob') return { found: named.map((file) => ({ file, why: why(spec) })), unread: [] };
  const answers = named.map((file) => ({ file, ...runInProcess({ ...spec, target: file }, root) }));
  return {
    found: answers.filter((a) => a.code === 0).map(({ file }) => ({ file, why: why(spec) })),
    unread: answers.filter((a) => a.code === 2).map((a) => clean(`${a.file}: ${a.why}`, 300)),
  };
}

/** Fewest directories first, so that the evidence nearest the project root is the one shown. */
const nearest = (a, b) => a.file.split('/').length - b.file.split('/').length || (a.file < b.file ? -1 : 1);

export function evidenceFor(specs, root, files) {
  const answers = specs.map((spec) => ask(spec, root, files));
  const all = answers.flatMap((a) => [...a.found].sort(nearest).slice(0, MAX_FILES_PER_SPEC)).sort(nearest);
  const found = all.filter((e, i) => all.findIndex((x) => x.file === e.file) === i);
  return { found, unread: [...new Set(answers.flatMap((a) => a.unread))] };
}

export function holds(needs, root, files) {
  if (!needs) return 'yes';
  const { found, unread } = evidenceFor(needs, root, files);
  if (found.length) return 'yes';
  return unread.length ? 'unknown' : 'no';
}
