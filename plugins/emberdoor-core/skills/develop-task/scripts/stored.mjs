/**
 * The files of a task as git stores them, by the id of each object, never as they are on the disk. Read by approved.mjs and
 * proofs.mjs. Every function throws when git cannot read the project, and nothing here fetches or writes.
 *   commitOf(root, ref), isBefore(root, one, other)
 *   filesAt(root, commit, folder)          `[{ mode, id, file }]` below a folder, or the one file with that path
 *   bytesOf(root, { id }), textOf(bytes)   the text is null when it is not UTF-8
 *   jsonOf(root, file, schema)             the value, or undefined when it is a link or does not follow its contract
 *   analysisIn(files, folder)              the one analysis among them, or `{ problem }`
 *   versionsOf(root, key, { here, folder })  the ids of the document in each of its versions, the oldest first
 */
import { contractProblems } from '../../../lib/contract-rules.mjs';
import { loadSchema, validate } from '../../../lib/emberdoor.mjs';
import { runGitWhole } from '../../../lib/safe-git.mjs';
import { FILES } from '../../../lib/task-analysis.mjs';

const MAX_FILE = 2 * 1024 * 1024;
export const isPlain = ({ mode }) => /^100(?:644|755)$/.test(mode);

const git = (root, ...args) => runGitWhole(root, args, { maxBuffer: MAX_FILE }).output;
const line = (root, ...args) => git(root, ...args).toString('utf8').trim();

/** The answer of a git command that ends with 1 for "no", or null. Any other failure is thrown. */
function orNull(ask) {
  try { return ask(); } catch (e) { if (e.status === 1) return null; throw e; }
}
export const commitOf = (root, ref) => orNull(() => line(root, 'rev-parse', '--verify', '-q', `${ref}^{commit}`));
export const isBefore = (root, one, other) => orNull(() => git(root, 'merge-base', '--is-ancestor', one, other)) !== null;

export function filesAt(root, commit, folder) {
  const listed = git(root, 'ls-tree', '-r', '-z', commit, '--', folder).toString('utf8').split('\0').filter(Boolean);
  return listed.map((row) => { const [, mode, id, file] = /^(\d{6}) \w+ ([0-9a-f]+)\t([^]+)$/.exec(row); return { mode, id, file }; });
}
export const bytesOf = (root, { id }) => git(root, 'cat-file', 'blob', id);

export function textOf(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

/** A JSON text in UTF-8, or undefined. A name that is there twice is refused: another reader could take the other value. */
export function strictJson(bytes) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    let kept = 0;
    const value = JSON.parse(text, function count(key, of) { if (!Array.isArray(this) && key !== '') kept += 1; return of; });
    const written = [...text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?/g)].filter(([, colon]) => colon).length;
    return written === kept ? value : undefined;
  } catch { return undefined; }
}
export const follows = (schema, value) => value !== undefined && validate(loadSchema(schema).schema, value).length === 0 && contractProblems(schema, value).length === 0;

export function jsonOf(root, file, schema) {
  const value = isPlain(file) ? strictJson(bytesOf(root, file)) : undefined;
  return follows(schema, value) ? value : undefined;
}

/** The analysis among the files, or why there is none to read. */
export function analysisIn(files, folder) {
  const names = Object.values(FILES);
  const found = files.filter(({ file }) => names.some((name) => file.toLowerCase() === `${folder}${name}`.toLowerCase()));
  if (found.length !== 1) return { problem: found.length ? 'two-languages' : 'no-analysis' };
  const language = Object.keys(FILES).find((one) => found[0].file === `${folder}${FILES[one]}`);
  if (!language) return { problem: 'other-name' };
  return isPlain(found[0]) ? { problem: null, language, ...found[0] } : { problem: 'not-a-plain-file' };
}

/** The branch of the analysis, here or as it was fetched last, whichever is further on. Null when it is gone. */
export function branchOf(root, key) {
  const [mine, theirs] = [`refs/heads/analysis/${key}`, `refs/remotes/origin/analysis/${key}`].map((ref) => commitOf(root, ref));
  return mine && theirs && isBefore(root, mine, theirs) ? theirs : mine ?? theirs;
}

/**
 * A version is a commit that changed the document, and its number is a count (desktop/docs/tasks/analysis.md). They are counted on
 * the branch of the analysis, or at `here` when it is gone. Null when a part of the history is not in this clone.
 */
export function versionsOf(root, key, { here, folder }) {
  if (line(root, 'rev-parse', '--is-shallow-repository') !== 'false') return null;
  const tip = branchOf(root, key) ?? here;
  const main = commitOf(root, 'refs/remotes/origin/HEAD');
  const isMerged = !main || main === tip || !analysisIn(filesAt(root, main, folder), folder).problem;
  const log = git(root, 'log', '-m', '--first-parent', '--raw', '--no-abbrev', '--no-renames', '--format=', tip, ...(isMerged ? [] : [`^${main}`]), '--', ...Object.values(FILES).map((name) => folder + name));
  const rows = log.toString('utf8').split('\n').filter((row) => row.startsWith(':'));
  return rows.map((row) => row.split(' ')[3]).filter((id) => !/^0+$/.test(id)).reverse();
}
