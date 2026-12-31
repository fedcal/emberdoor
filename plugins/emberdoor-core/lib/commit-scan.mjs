/**
 * The credentials a commit would add (REQ-CMP-009). The write gate sees what a session writes; a line that came another
 * way, from an editor or a program, is seen here: `git commit` is stopped before it stores the line in the history.
 *
 * Only ADDED lines are read: one that a commit removes or leaves alone is not a reason to stop it. What goes in is what
 * git says: the index, and the working tree where the same command adds files or uses `-a` or a path. The answer names
 * the file, the line and the kind, never the text.
 *
 * git runs through lib/safe-git.mjs, so it starts no program that the repository names. Where the repository names a
 * filter, reading the working tree would start it: that part is then not looked through, and the person is asked.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { timeLeft } from './judge-budget.mjs';
import { FILTERS, namedByProject, runGit } from './safe-git.mjs';
import { gitCall } from './shell-questions.mjs';
import { commandName } from './shell-tokens.mjs';
import { findSecret, secretExempt } from './write-rules.mjs';

/** The gate of a commit whose content could not be read. A credential that is found has the gate of its own kind. */
export const UNSCANNED = 'commit-scan';
export const UNSCANNED_WHY = Object.freeze({
  large: 'The lines this commit adds are too many to look through for credentials. Commit in smaller parts, or look yourself and confirm.',
  filters: 'This repository names a program that git runs to read changed files, so Emberdoor did not look through the working tree for credentials. Run `git add` in one call and `git commit` in the next: what is staged is looked through.',
  failed: 'Emberdoor could not read what this commit adds, so nobody looked for credentials in it. Run `git status` to see what is wrong, or look yourself and confirm.',
});
export const COMMIT_SECRET = ({ file, line }) => `The commit would add it to the history in \`${file}\`${line ? `, line ${line}` : ''}. Take it out of the file and of the index, and replace the credential if it was real: a later commit does not remove it from the history.`;

const MAX_BYTES = 32 * 1024 * 1024;
const MAX_FILE = 1024 * 1024;
const MAX_FILES = 500;
const DIFF = ['-c', 'core.quotePath=false', '-c', 'diff.renameLimit=2000', 'diff', '--no-color', '--no-ext-diff', '--no-textconv', '--unified=0', '--find-renames', '--src-prefix=a/', '--dst-prefix=b/', '--submodule=short'];

/** `{ text }`, or `{ problem, status }`: `none` where there is no git or no repository, so no commit either. */
function git(cwd, args) {
  try { return { text: runGit(cwd, args, { timeoutMs: Math.max(200, Math.min(4000, timeLeft() - 300)), maxBuffer: MAX_BYTES }) }; } catch (err) {
    if (err.code === 'ENOBUFS') return { problem: 'large' };
    return { problem: err.code === 'ENOENT' || err.status === 128 ? 'none' : 'failed', status: err.status };
  }
}

/** `[{ file, lines: [{ at, text }] }]`: the added lines of a unified diff. */
export function addedLines(diff) {
  const files = [];
  let current = null;
  let at = 0;
  let inHunk = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) { current = null; inHunk = false; } else if (!inHunk && line.startsWith('+++ ')) {
      const name = line.slice(4).replace(/\t$/, '').replace(/^"(.*)"$/, '$1');
      current = name === '/dev/null' ? null : { file: name.replace(/^b\//, ''), lines: [] };
      if (current) files.push(current);
    } else if (line.startsWith('@@ ')) { inHunk = true; at = Number(/\+(\d+)/.exec(line)?.[1] ?? 0); } else if (inHunk && line.startsWith('+') && current) { current.lines.push({ at, text: line.slice(1) }); at += 1; }
  }
  return files;
}

/** Largest file, and how many, of those git calls binary that are looked through as text. */
const MAX_UNCOMPARED = 200;
/**
 * The added lines of the files that git does not compare: it takes them for binary, or an attribute such as `-diff`
 * says so. A text in UTF-16 is one of them: without its zero bytes a credential in it reads as any other.
 */
function uncompared(cwd, args) {
  const listed = git(cwd, [...args.filter((a) => a !== '--'), '--no-renames', '--numstat', '-z', '--']);
  const names = (listed.text ?? '').split('\0').filter((l) => l.startsWith('-\t-\t')).map((l) => l.slice(4)).filter((f) => {
    try { return fs.statSync(path.join(top(cwd), f)).size <= MAX_FILE; } catch { return true; }
  }).slice(0, MAX_UNCOMPARED);
  if (!names.length) return [];
  const { text } = git(cwd, [...args.filter((a) => a !== '--'), '--no-renames', '--text', '--', ...names.map((f) => `:(top,literal)${f}`)]);
  return text ? addedLines(text.replaceAll('\0', '')) : [];
}
const top = (cwd) => git(cwd, ['rev-parse', '--show-toplevel']).text?.trim() ?? cwd;

/** The credentials among the added lines, at most one for each file: `[{ detector, file, line }]`. */
function secretsIn(files) {
  const found = [];
  for (const { file, lines } of files) {
    if (secretExempt({ rel: file })) continue;
    const detector = lines.length ? findSecret(lines.map((l) => l.text).join('\n')) : null;
    if (detector) found.push({ detector, file, line: lines.find((l) => findSecret(l.text))?.at ?? lines[0].at });
  }
  return found;
}

const VALUE = /^(?:-[A-Za-z]*[mFCct]|--(?:message|file|author|date|template|reuse-message|reedit-message|fixup|squash|trailer|cleanup|pathspec-from-file))$/;
/** `{ all, paths, nothing }` of the words after `git commit`. */
function commitWords(args) {
  const paths = [];
  let [all, nothing] = [false, false];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--') { paths.push(...args.slice(i + 1)); break; }
    if (/^(?:--dry-run|--help|-h)$/.test(a)) nothing = true;
    if (/^--all$|^-[^-mFCctSu]*a/.test(a)) all = true;
    if (VALUE.test(a)) i += 1; else if (!a.startsWith('-')) paths.push(a);
  }
  return { all, paths, nothing };
}

/** Files that git does not follow yet and `git add <paths>` takes in, read from the disk. */
function newFiles(cwd, paths) {
  const list = git(cwd, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...paths]);
  if (list.problem) return list;
  const names = list.text.split('\0').filter(Boolean);
  if (names.length > MAX_FILES) return { problem: 'large' };
  const files = [];
  for (const file of names) {
    try {
      const full = path.join(cwd, file);
      const st = fs.lstatSync(full);
      if (!st.isFile()) continue;
      if (st.size > MAX_FILE) { files.push({ file, tooLarge: true }); continue; }
      const text = fs.readFileSync(full, 'utf8');
      if (!text.includes('\0')) files.push({ file, lines: text.split('\n').map((t, i) => ({ at: i + 1, text: t })) });
    } catch { return { problem: 'failed' }; }
  }
  return files.some((f) => f.tooLarge) ? { files: files.filter((f) => !f.tooLarge), problem: 'large' } : { files };
}

/** What one commit adds: `{ secret }`, `{ problem }` or `{}`. `added`: the paths that `git add` names before it in the command, null for none. */
function scanCommit({ cwd, args }, added) {
  const { all, paths, nothing } = commitWords(args);
  if (nothing) return {};
  const wantsTree = all || paths.length > 0 || added !== null;
  const filtered = wantsTree && namedByProject(cwd, FILTERS);
  const fromTree = wantsTree && !filtered;
  const born = git(cwd, ['rev-parse', '--verify', '--quiet', 'HEAD']);
  if (born.problem === 'none') return {};
  if (born.problem && born.status !== 1) return { problem: 'failed' };
  const base = born.problem ? [] : ['HEAD'];
  // Without a first commit there is nothing to compare the working tree with: the index is, and the tree against the index.
  const asked = [[...DIFF, '--cached'], ...(fromTree ? [[...DIFF, ...base]] : [])];
  const diffs = asked.map((a) => git(cwd, [...a, '--']));
  const failed = diffs.find((d) => d.problem);
  const files = diffs.flatMap((d, i) => (d.text ? [...addedLines(d.text), ...(/^Binary files /m.test(d.text) ? uncompared(cwd, asked[i]) : [])] : []));
  const fresh = added?.length ? newFiles(cwd, added) : {};
  let secrets = secretsIn([...files, ...(fresh.files ?? [])]);
  // A merge brings in lines that are in the history already, on the other side: only what is new to both counts.
  if (secrets.length && !git(cwd, ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']).problem) {
    const other = git(cwd, [...DIFF, ...(fromTree ? [] : ['--cached']), 'MERGE_HEAD', '--']);
    const isNew = new Set([...(fresh.files ?? []).map((f) => f.file), ...(other.problem ? secrets : secretsIn(addedLines(other.text))).map((s) => s.file)]);
    secrets = secrets.filter((s) => isNew.has(s.file));
  }
  if (secrets.length) return { secret: secrets[0] };
  const problem = failed?.problem ?? fresh.problem ?? (filtered ? 'filters' : undefined);
  return problem ? { problem: problem === 'none' ? 'failed' : problem } : {};
}

/**
 * The first commit of the command that would add a credential, or that could not be looked through.
 * A folder that the command does not tell (`cd "$(git rev-parse --show-toplevel)"`) is taken to be `session`, where it runs.
 * @returns {{ secret: { detector: object, file: string, line: number } } | { problem: 'large'|'filters'|'failed' } | null}
 */
export function commitScan(command, placed, session = null) {
  if (!/commit/.test(command.replace(/["'\\]/g, ''))) return null;
  let added = null;
  let problem = null;
  for (const at of placed()) {
    if (commandName(at.name) !== 'git') continue;
    const read = gitCall(at);
    const call = read && { ...read, cwd: read.cwd ?? session };
    if (call?.sub === 'add' || call?.sub === 'stage') {
      const names = call.args.filter((a) => a && !a.startsWith('-'));
      added = [...(added ?? []), ...(names.length ? names.map((n) => (call.cwd ? path.resolve(call.cwd, n) : n)) : call.args.some((a) => /^(?:-[A-Za-z]*A[A-Za-z]*|--all|--no-ignore-removal)$/.test(a)) && call.cwd ? [call.cwd] : [])];
    }
    // In a folder that is no folder yet there is nothing to read.
    if (call?.sub !== 'commit' || !call.cwd || !path.isAbsolute(call.cwd) || !fs.existsSync(call.cwd)) continue;
    const found = scanCommit(call, added);
    if (found.secret) return found;
    problem ??= found.problem ?? null;
  }
  return problem ? { problem } : null;
}
