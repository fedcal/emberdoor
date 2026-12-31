/**
 * What `git worktree remove` would delete for good (REQ-CMP-003, gate `worktree-files`). git refuses, without
 * `--force`, when a worktree holds a new file that it does not ignore; it says nothing about the ignored ones, such as a
 * local `.env`, notes or the output of another session, nor about commits that only its detached HEAD holds.
 *
 * The worktree is the one git would take: its list is asked, and a name is matched as git matches it, by the last parts
 * of a path first and as a path second. A name that no worktree has removes nothing, for git stops there. When it cannot
 * be told which one goes, that is asked. What is refused is a loss that was seen: files in no commit, or commits on no branch.
 *
 * A worktree that the same command makes is not there yet. It is clean when all that runs before its removal is known
 * to write nothing in it, a job left running before included; else that is asked, and a removal in a command of its
 * own answers by itself.
 *
 * Folders that a tool fills again from what is committed are left out, and so are Emberdoor's own records of a session
 * and what the project lists in `rebuildablePaths`. Not seen: a removal through an alias, `xargs` or a script, what a
 * `post-checkout` hook puts in a worktree that the same command makes, and a change to a committed file that git was told not to look at (`--skip-worktree`).
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { foldName } from './fold-name.mjs';
import { gitLimit } from './judge-budget.mjs';
import { oneLine } from './emberdoor.mjs';
import { readsOnly } from './read-only-commands.mjs';
import { realPlace } from './real-place.mjs';
import { runGit } from './safe-git.mjs';
import { gitCall } from './shell-questions.mjs';
import { QUOTED_GT, commandName } from './shell-tokens.mjs';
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
    return runGit(dir, args, { timeoutMs: gitLimit(), maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);
  } catch { return null; }
}

/** The files of the worktree at `dir` that are in no commit, ignored, new, staged or only announced with `git add -N`: names, or null when git cannot say. */
export function neverCommitted(dir) {
  const others = ask(dir, ['ls-files', '--others', '-z', ...MADE_AGAIN.map((p) => `--exclude=${p}`)]);
  const staged = others && ask(dir, ['diff', '--cached', '--name-only', '--no-renames', '--diff-filter=A', '-z']);
  const announced = staged && ask(dir, ['diff', '--name-only', '--no-renames', '--diff-filter=A', '-z']);
  return announced && [...new Set([...others, ...staged, ...announced])].filter((f) => !OWN_RECORDS.test(f));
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
const endsIn = (list, name) => {
  const parts = same(name.replaceAll('\\', '/'));
  return list.filter(({ dir }) => { const d = same(dir.replaceAll('\\', '/')); return d === parts || d.endsWith(`/${parts}`); });
};
const several = (list, name) => /[$`*?[]/.test(name) || endsIn(list, name).length > 1;
/** The worktrees that `name` can mean from `cwd`: the only one whose path ends in those parts, and the one at that path. */
function meant(list, name, cwd) {
  const ending = endsIn(list, name);
  const at = path.resolve(cwd, name);
  const place = same(realPlace(at) ?? at);
  return [...new Set([...(ending.length === 1 ? ending : []), ...list.filter(({ dir }) => same(realPlace(dir) ?? dir) === place)])];
}

/** The folder that a call of `git worktree add` makes, or null when the text does not tell it. */
function madeBy({ args, cwd }) {
  const rest = args.slice(1);
  const at = rest.findIndex((a, i) => !a.startsWith('-') && !/^(?:-[bB]|--reason)$/.test(rest[i - 1] ?? ''));
  return cwd && rest[at] ? path.resolve(cwd, rest[at]) : null;
}

/** Calls of `git worktree` that put nothing in another worktree. */
const TREE_CALLS = new Set(['add', 'list', 'lock', 'prune', 'remove', 'unlock']);
/** The scripts of sed that write no file: print or delete lines, and `s/a/b/` with no `w` or `e`. */
const SED_READS = /^(?:[\d,$]*[pdq]|[\d,$]*s([^\w\s\\])(?:(?!\1)[^\\\n])*\1(?:(?!\1)[^\\\n])*\1[gIp\d]*)$/;
/** `awk` and `sed` write the file that their script names, and it is one word of the command: does the script do that, or not say? */
function scriptWrites(name, args) {
  if (/^[gmn]?awk$/.test(name)) return args.some((a) => a.includes(QUOTED_GT) || /[>|]|system|^-[A-Za-z]*[fi]/.test(a));
  if (!/^g?sed$/.test(name)) return false;
  const given = args.flatMap((a, i) => (/^(?:-[A-Za-z]*e|--expression)$/.test(a) ? [args[i + 1] ?? ''] : []));
  const scripts = given.length ? given : args.filter((a) => !a.startsWith('-')).slice(0, 1);
  return args.some((a) => /^--expression=|^-[A-Za-z]*e./.test(a)) || !scripts.every((t) => SED_READS.test(t));
}
/** Can this command leave something in `dir`? Yes, unless all of it is known and it only reads, or writes elsewhere. */
function mayWriteIn(dir, { name, args, cwd, vars = [], writes = [] }) {
  if (vars.length || args.includes(null) || scriptWrites(commandName(name), args)) return true;
  const inside = (file) => {
    if (file === null || (!cwd && !path.isAbsolute(file))) return true;
    const at = path.resolve(cwd ?? '/', file);
    return `${same(realPlace(at) ?? at)}/`.startsWith(`${same(realPlace(dir) ?? dir)}/`);
  };
  if (writes.some(inside)) return true;
  const call = commandName(name) === 'git' ? gitCall({ args, cwd }) : null;
  if (call?.sub === 'worktree') return !TREE_CALLS.has(call.args[0]);
  if (call?.sub === 'commit') return true; // on a detached HEAD only this worktree would hold it
  return !readsOnly({ name, args, operands: args.filter((a) => !a.startsWith('-')) }, { git: call && { sub: call.sub, rest: call.args } });
}
/** The text gives a word a meaning of its own, so the name of a command says nothing. */
const RENAMES = /\(\s*\)|\b(?:alias|function)\b/;

/** A lone `&`: a job that goes on while the next commands run. Not `&&`, `2>&1` or `&>`. */
const BACKGROUND = /(?<![&<>\\])&(?![&>])/;
/** Can what runs before the worktree is made still write in it: a job left running, or a link that leads there? */
function reachesInto(dir, before, between, command) {
  if (BACKGROUND.test(command) && before.some((c) => mayWriteIn(dir, c))) return true;
  return before.some((c) => /^(?:ln|link|mklink|new-item|ni)$/.test(commandName(c.name))) && between.some((c) => c.writes?.length);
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
 * `{ dir, problem, ask }` when the worktree cannot be told, which is a question and not a refusal.
 * `{ dir, spared }` when all that goes is on the project's list, which is said and not refused. Else null.
 */
export function worktreeLoss(command, placed, rebuildable = []) {
  if (!/worktree/.test(command.replace(/["'\\]/g, ''))) return null;
  let told = null;
  let asked = null;
  const doubt = (dir, problem) => { asked ??= { dir, problem, ask: true }; };
  let made = []; // by this same command: `{ dir, from }`
  const all = placed();
  for (const [i, at] of all.entries()) {
    if (commandName(at.name) !== 'git') continue;
    const call = gitCall(at);
    if (call?.sub !== 'worktree') continue;
    const dir = call.args[0] === 'add' ? madeBy(call) : null;
    if (dir) made = [...made.filter((m) => m.dir !== dir), { dir, from: i + 1 }];
    if (call.args[0] !== 'remove') continue;
    const rest = call.args.slice(1);
    const end = rest.indexOf('--');
    const names = end === -1 ? rest.filter((a) => !a.startsWith('-')) : [...rest.slice(0, end).filter((a) => !a.startsWith('-')), ...rest.slice(end + 1)];
    if (!names.length) continue; // git prints how it is used
    const [name] = names;
    if (names.length > 1 || names.includes('')) { doubt(name, 'untold'); continue; }
    if (!call.cwd) { doubt(name, 'folder'); continue; }
    const list = worktrees(call.cwd);
    if (!list && !/GIT_|--git-dir/.test(command) && noRepository(call.cwd)) continue;
    if (!list) { doubt(name, 'list'); continue; }
    const found = [...meant(list, name, call.cwd), ...meant(made, name, call.cwd)];
    // Only a command before this one could have made or named it.
    if (!found.length) { if (several(list, name) || all.slice(0, i).some((c) => mayWriteIn(path.resolve(call.cwd, name), c))) doubt(name, 'none'); continue; }
    for (const tree of found) {
      if (tree === list[0]) continue; // the main one: git refuses it
      if (made.includes(tree)) {
        const middle = all.slice(tree.from, i);
        if (RENAMES.test(command) || middle.some((c) => mayWriteIn(tree.dir, c)) || reachesInto(tree.dir, all.slice(0, tree.from - 1), middle, command)) doubt(name, 'between');
        continue;
      }
      const { files, commits, spared } = lostWith(tree, list[0].dir, rebuildable);
      if (files?.length || commits) return { dir: name, files: files ?? [], commits };
      if (files === null || commits === null) asked ??= { dir: name, files, commits, ask: true };
      if (spared) told ??= { dir: name, spared };
    }
  }
  return asked ?? told;
}

const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const PROBLEM = {
  untold: 'the command does not say which one',
  folder: 'the command does not say in which folder it runs',
  list: 'git gave no list of worktrees there',
  none: 'no worktree, or more than one, has that name',
};
export function worktreeWhy({ dir, files, commits, problem }) {
  const which = dir ? ` (\`${oneLine(shown(dir)).slice(0, 200)}\`)` : '';
  if (problem === 'between') return `It makes a worktree and removes it in the same command${which}, and Emberdoor cannot tell whether what runs in between leaves files or commits there. Remove it in a command of its own: Emberdoor then looks at what it holds, and lets a clean one go.`;
  if (problem) return `It removes a worktree, and Emberdoor cannot tell what would be lost: ${PROBLEM[problem]}${which}. ${problem === 'none' && path.isAbsolute(dir) ? 'Compare the path with what `git worktree list` prints.' : 'Write the one path that `git worktree list` prints, in full: `git -C <project> worktree remove <path>`.'}`;
  if (files === null) return 'It removes a worktree, and Emberdoor could not list the files there that are in no commit. Look at them with `git -C <worktree> status --ignored` first.';
  const said = [];
  if (files.length) said.push(`It removes a worktree that holds ${count(files.length, 'file')} never committed, and nothing brings them back: ${files.slice(0, LISTED).map((f) => `\`${oneLine(shown(f)).slice(0, 200)}\``).join(', ')}${files.length > LISTED ? ` and ${files.length - LISTED} more` : ''}. Commit them on a branch or copy them out of the worktree, or delete by name the ones that are not needed; then remove the worktree.`);
  if (commits === null) said.push('Its HEAD is on no branch, and Emberdoor could not tell whether a branch holds its commits.');
  else if (commits) said.push(`It removes a worktree whose HEAD is on no branch, with ${count(commits, 'commit')}${commits === 100 ? ' or more' : ''} that no branch or tag holds. Keep them first: \`git -C <worktree> branch <name>\`.`);
  return said.join('\n');
}
/** What is said, and not refused, when all that goes is on the project's list. */
export const sparedNote = ({ dir, spared }) => `Emberdoor gate \`${WORKTREE_FILES}\`: the worktree \`${oneLine(shown(dir)).slice(0, 200)}\` holds ${count(spared, 'file')} never committed, all of them on this project's list \`rebuildablePaths\`, so the removal goes on.`;
