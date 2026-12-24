/**
 * What a project's files say about it (ROADMAP M104). Node standard library only.
 *
 *   projectFiles(root, lists)          one walk for every spec in every list. { files, problems }.
 *   evidenceFor(specs, root, files)    the specs that hold. { found: [{ file, why }], unread: [reason] }.
 *   holds(needs, root, files)          'yes', 'no', or 'unknown' when only an unreadable file could tell.
 *
 * The specs are the in-process check kinds of lib/check-kinds.mjs. The walk is the one of `eol`: it
 * leaves out installed packages, build output and hidden directories, and follows no link, so another
 * project's manifest is never taken for this one's.
 */

import { globToRegExp, runInProcess, specProblem } from '../check-kinds.mjs';
import { clean, findFiles } from '../eol/files.mjs';

const MAX_FILES_PER_SPEC = 5;

/** Why a spec cannot be asked here, or null. Unlike a check, its target may be a glob for every kind. */
export function evidenceProblem(spec) {
  const target = spec?.target ?? '';
  const problem = specProblem({ kind: 'glob', target }) ?? specProblem(/[*?{]/.test(target) ? { ...spec, target: 'any-file' } : spec);
  if (problem) return problem;
  try { globToRegExp(target); return null; } catch { return `the glob ${target} cannot be read: braces hold plain words, separated by commas`; }
}

export function projectFiles(root, lists) {
  const wanted = lists.flat().map((spec) => globToRegExp(spec.target));
  const { files, problems } = findFiles(root, (name, rel) => wanted.some((re) => re.test(rel)));
  return { files: files.map((f) => f.rel), problems: problems.map((p) => clean(p, 300)) };
}

function why(spec) {
  if (spec.kind === 'glob') return 'the file is there';
  if (spec.kind === 'regex') return 'it holds the text looked for';
  return spec.equals === undefined ? `it has ${spec.path}` : `${spec.path} is ${JSON.stringify(spec.equals)}`;
}

function ask(spec, root, files) {
  const matching = files.filter((f) => globToRegExp(spec.target).test(f));
  if (spec.kind === 'glob') return { found: matching.map((file) => ({ file, why: why(spec) })), unread: [] };
  const answers = matching.map((file) => ({ file, ...runInProcess({ ...spec, target: file }, root) }));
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
  const found = all.filter((e, i) => all.findIndex((x) => x.file === e.file) === i).map((e) => ({ ...e, file: clean(e.file, 200) }));
  return { found, unread: [...new Set(answers.flatMap((a) => a.unread))] };
}

export function holds(needs, root, files) {
  if (!needs) return 'yes';
  const { found, unread } = evidenceFor(needs, root, files);
  if (found.length) return 'yes';
  return unread.length ? 'unknown' : 'no';
}
