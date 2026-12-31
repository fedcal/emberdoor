/**
 * What `git worktree remove` would delete for good (REQ-CMP-003, gate `worktree-files`). git refuses, without
 * `--force`, when a worktree holds a new file that it does not ignore; it says nothing about the ignored ones, such as a
 * local `.env`, notes or the output of another session, nor about commits that only its detached HEAD holds.
 *
 * The worktree is the one git would take: its list is asked, and a name is matched as git matches it, by the last parts
 * of a path first and as a path second. A name that is not one worktree is refused, because nobody then knows what goes.
 *
 * Folders that a tool fills again from what is committed are left out, and so are Emberdoor's own records of a session
 * and what the project lists in `rebuildablePaths`. Not seen: a removal through an alias, `xargs` or a script, and a
 * change to a committed file that git was told not to look at (`--skip-worktree`).
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { foldName } from './fold-name.mjs';
import { timeLeft } from './judge-budget.mjs';
import { oneLine } from './emberdoor.mjs';
import { realPlace } from './real-place.mjs';
import { runGit } from './safe-git.mjs';
import { gitCall } from './shell-questions.mjs';
import { commandName } from './shell-tokens.mjs';
import { STATE_DIRS } from './names.mjs';
import { FOLD_CASE, globMatch, shown } from './write-rules.mjs';

export const WORKTREE_FILES = 'worktree-files';
/** What a package manager or a test runner makes again. A build folder is not here: it can hold a result nobody else has. */
export const MADE_AGAIN = Object.freeze(['node_modules/', '__pycache__/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/', '.DS_Store']);
const OWN_RECORDS = new RegExp(`^(?:${STATE_DIRS.map((d) => d.replace('.', '\\.')).join('|')})/(?:metrics/|scratch/[^/]+/read-ledger\\.txt$)`);
const LISTED = 10;

/** The answer of git as a list, or null when it gives none. */
function ask(dir, args) {
  try {
    return runGit(dir, args, { timeoutMs: Math.max(200, Math.min(4000, timeLeft() - 300)), maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);
  } catch { return null; }
}

/** The files of the worktree at `dir` that are in no commit, ignored, new or staged: names, or null when git cannot say. */
export function neverCommitted(dir) {
  const others = ask(dir, ['ls-files', '--others', '-z', ...MADE_AGAIN.map((p) => `--exclude=${p}`)]);
  const staged = others && ask(dir, ['diff', '--cached', '--name-only', '--no-renames', '--diff-filter=A', '-z']);
  return staged && [...new Set([...others, ...staged])].filter((f) => !OWN_RECORDS.test(f));
}

/** The worktrees of the repository around `cwd`, the main one first: `{ dir, detached }`, or null. */
function worktrees(cwd) {
  const lines = ask(cwd, ['worktree', 'list', '--porcelain', '-z']);
  if (!lines) return null;
  const out = [];
  for (const line of lines) {
    if (line.startsWith('worktree ')) out.push({ dir: line.slice('worktree '.length), detached: false, head: null });
    else if (line === 'detached') out.at(-1).detached = true;
    else if (line.startsWith('HEAD ')) out.at(-1).head = line.slice('HEAD '.length);
  }
  return out;
}

/** Is there no repository at `cwd` or above it, by what is on disk? Then git removes nothing. An empty `.git` is none. */
function noRepository(cwd) {
  if (process.env.GIT_DIR || !fs.existsSync(cwd)) return false;
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    const inside = path.join(dir, '.git');
    let entry = null;
    try { entry = fs.lstatSync(inside); } catch (err) { if (err.code !== 'ENOENT') return false; }
    if (entry && (!entry.isDirectory() || fs.readdirSync(inside).length)) return false;
    if (fs.existsSync(path.join(dir, 'HEAD'))) return false; // a bare one, or the inside of one
    if (path.dirname(dir) === dir) return true;
  }
}

const same = (p) => (FOLD_CASE ? foldName(p) : p);
/** The worktrees that `name` can mean from `cwd`: the only one whose path ends in those parts, and the one at that path. */
function meant(list, name, cwd) {
  const parts = same(name.replaceAll('\\', '/'));
  const ending = list.filter(({ dir }) => { const d = same(dir.replaceAll('\\', '/')); return d === parts || d.endsWith(`/${parts}`); });
  const at = path.resolve(cwd, name);
  const place = same(realPlace(at) ?? at);
  return [...new Set([...(ending.length === 1 ? ending : []), ...list.filter(({ dir }) => same(realPlace(dir) ?? dir) === place)])];
}

/** What is lost with one worktree: `{ files, commits, spared }`; `files` null when git cannot list them. */
function lostWith({ dir, detached, head }, main, rebuildable) {
  const there = fs.existsSync(dir);
  const all = there ? neverCommitted(dir) : [];
  const spared = (all ?? []).filter((f) => rebuildable.some((g) => globMatch(g.endsWith('/') ? `${g}**` : g, f, FOLD_CASE)));
  const loose = detached ? ask(main, ['log', '-z', '--format=%h', '--max-count=100', head, '--not', '--branches', '--tags', '--remotes']) : [];
  return { files: all && all.filter((f) => !spared.includes(f)), commits: loose ? loose.length : null, spared: spared.length };
}

/**
 * The first `git worktree remove` of the command that would lose something: `{ dir, files, commits }`, or
 * `{ dir, problem }` when the worktree cannot be told. `{ dir, spared }` when all that goes is on the
 * project's list, which is said and not refused. Else null.
 */
export function worktreeLoss(command, placed, rebuildable = []) {
  if (!/worktree/.test(command.replace(/["'\\]/g, ''))) return null;
  let told = null;
  for (const at of placed()) {
    if (commandName(at.name) !== 'git') continue;
    const call = gitCall(at);
    if (call?.sub !== 'worktree' || call.args[0] !== 'remove') continue;
    const rest = call.args.slice(1);
    const end = rest.indexOf('--');
    const names = end === -1 ? rest.filter((a) => !a.startsWith('-')) : [...rest.slice(0, end).filter((a) => !a.startsWith('-')), ...rest.slice(end + 1)];
    if (!names.length) continue; // git prints how it is used
    const [name] = names;
    if (names.length > 1 || names.includes('')) return { dir: name, problem: 'untold' };
    if (!call.cwd) return { dir: name, problem: 'folder' };
    const list = worktrees(call.cwd);
    if (!list && !/GIT_/.test(command) && noRepository(call.cwd)) continue;
    if (!list) return { dir: name, problem: 'list' };
    const found = meant(list, name, call.cwd);
    if (!found.length) return { dir: name, problem: 'none' };
    for (const tree of found) {
      if (tree === list[0]) continue; // the main one: git refuses it
      const { files, commits, spared } = lostWith(tree, list[0].dir, rebuildable);
      if (files === null || files.length || commits !== 0) return { dir: name, files, commits };
      if (spared) told ??= { dir: name, spared };
    }
  }
  return told;
}

const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const PROBLEM = {
  untold: 'the command does not say which one',
  folder: 'the command does not say in which folder it runs',
  list: 'git gave no list of worktrees there',
  none: 'no worktree, or more than one, has that name',
};
export function worktreeWhy({ dir, files, commits, problem }) {
  if (problem) return `It removes a worktree, and Emberdoor cannot tell what would be lost: ${PROBLEM[problem]}${dir ? ` (\`${oneLine(shown(dir)).slice(0, 200)}\`)` : ''}. Write the one path that \`git worktree list\` prints, in full: \`git -C <project> worktree remove <path>\`.`;
  if (files === null) return 'It removes a worktree, and Emberdoor could not list the files there that are in no commit. Look at them with `git -C <worktree> status --ignored` first.';
  const said = [];
  if (files.length) said.push(`It removes a worktree that holds ${count(files.length, 'file')} never committed, and nothing brings them back: ${files.slice(0, LISTED).map((f) => `\`${oneLine(shown(f)).slice(0, 200)}\``).join(', ')}${files.length > LISTED ? ` and ${files.length - LISTED} more` : ''}. Commit them on a branch or copy them out of the worktree, or delete by name the ones that are not needed; then remove the worktree.`);
  if (commits === null) said.push('Its HEAD is on no branch, and Emberdoor could not tell whether a branch holds its commits.');
  else if (commits) said.push(`It removes a worktree whose HEAD is on no branch, with ${count(commits, 'commit')}${commits === 100 ? ' or more' : ''} that no branch or tag holds. Keep them first: \`git -C <worktree> branch <name>\`.`);
  return said.join('\n');
}
/** What is said, and not refused, when all that goes is on the project's list. */
export const sparedNote = ({ dir, spared }) => `Emberdoor gate \`${WORKTREE_FILES}\`: the worktree \`${oneLine(shown(dir)).slice(0, 200)}\` holds ${count(spared, 'file')} never committed, all of them on this project's list \`rebuildablePaths\`, so the removal goes on.`;
