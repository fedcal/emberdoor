/**
 * Shell commands that a person is asked about, although an agent often has a reason for them: they are part of ordinary
 * work, and refusing them would teach people to switch the gate off. What each one costs decides:
 *
 *  - `git-discard-work` ASKS. Forced removal of a worktree and `checkout -- .` lose changes that are in no commit;
 *    `branch -D` can lose commits that only the reflog still knows, for a time; `stash -u` loses nothing, but takes
 *    the files of everyone who works in that folder. Git has a careful form of each, and the message names it.
 *  - `git-commit-default-branch` ASKS, unless the project chose otherwise (`defaultBranchCommit`: off, ask, deny).
 *    Nothing is lost: work that nobody reviewed lands where the others start from. It asks each time. Asking once per
 *    session would let the same command pass on the second try after a person said no.
 *  - `project-folder-removal` ASKS, with no override: `rm -r` or `mv` of the folder that holds the project takes the
 *    settings of every gate with it, and those are never covered by an override.
 *
 * It also hands on the subjects of the commits, which lib/commit-message.mjs judges: they are read in the same pass.
 *
 * In a session that nobody watches a question is a refusal, so every message says how to go on without an answer.
 * Reads the disk only to tell branches and folders. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import path from 'node:path';
import { commitSubject } from './commit-message.mjs';
import { changesNothing } from './git-worlds.mjs';
import { commitPlace, gitFolders, isFolder, knowsBranch } from './default-branch.mjs';
import { foldName } from './fold-name.mjs';
import { placedCommands } from './placed-commands.mjs';
import { PLAIN_READERS } from './read-only-commands.mjs';
import { newPlaces, realPlace } from './real-place.mjs';
import { targetFolders } from './shell-tokens.mjs';
import { commandName, resolveAgainst } from './switchboard-write.mjs';
import { FOLD_CASE } from './write-rules.mjs';

/** The ids of the gates here. */
export const DISCARD = 'git-discard-work';
export const COMMIT = 'git-commit-default-branch';
export const REMOVAL = 'project-folder-removal';

/** Does this git call leave the files of the folder as they are? `git switch`, `restore`, `pull` and `stash` write them. */
function gitWritesNoFile({ sub, args }) {
  if (args.some((a) => /^(?:-o|--ou)/.test(a)) || /^(?:archive|format-patch|submodule|worktree)$/.test(sub)) return false;
  if (changesNothing(sub, args) || ['add', 'stage', 'commit', 'branch', 'tag', 'fetch', 'remote'].includes(sub)) return true;
  return /^(?:switch|checkout)$/.test(sub) && args.length === 2 && /^(?:-[cCbB]|--create)$/.test(args[0]); // a new branch from here
}

/** Commands that write no file unless the shell sends their output to one. */
const WRITES_NO_FILE = new Set([...PLAIN_READERS, 'echo', 'printf', 'cd', 'pwd', 'true', 'test', '[', 'export', 'set', 'sleep']);

export const UNWATCHED = 'In a session that nobody watches, this question is a refusal.';

export const DISCARD_WHY = Object.freeze({
  worktree: 'It removes a worktree even when it holds changes that are in no commit, and nothing brings them back. Run `git worktree remove` without `--force`: git then refuses if a file was changed or added. Commit those files first, or show the person what would be lost.',
  branch: 'It deletes a branch even when its commits are on no other branch. Use `git branch -d`, which deletes a merged branch only, or give the commits another name first.',
  tree: 'It replaces every changed file of a folder with an older version, and changes that are in no commit are gone. Name the files, or commit to a work branch first.',
  stash: 'It takes all changes and all untracked files out of the folder, also those of a person or another session that works there. Commit to a work branch, or name the paths after `--`.',
});
export const COMMIT_WHY = (branch) => `This commit goes to \`${branch}\`, the default branch of this repository, where others start from and nobody has reviewed it yet. `
  + 'To work on a branch of your own, run `git switch -c <name>`, which keeps your changes, and commit there. '
  + 'A project where commits belong on this branch sets `"defaultBranchCommit": "off"` in its Emberdoor configuration, which a person edits.';
export const REMOVAL_WHY = 'It deletes or moves the folder that holds this project, with its Emberdoor settings and memory. Name what is to be removed inside the folder instead, or let the person do it.';
export const NOT_TOLD = 'Emberdoor could not tell whether a commit in this session goes to the default branch, so it let it pass and did not ask. '
  + 'Either the command does not say which folder it commits in, or the repository does not say which branch is its default. For the second, where the repository has a remote, `git remote set-head origin --auto` records it.';

const WORTH_READING = /\b(?:git|rm|mv|rmdir|rd|ri|del|erase|mi|move|ren|rni)\b|remove-item|move-item|rename-item/i;
const GLOBAL_WITH_VALUE = new Set(['-c', '--namespace', '--exec-path', '--config-env']);
/** Git accepts a long option cut short. */
const longIs = (arg, name, least) => arg.length >= least && name.startsWith(arg);
const cluster = (arg, letters) => /^-[A-Za-z]+$/.test(arg) && [...letters].some((l) => arg.includes(l));
const has = (args, letters, name, least = 5) => args.some((a) => cluster(a, letters) || longIs(a, name, least));

/** `{ sub, args, cwd }` of a call of git, null when the subcommand is not known. `cwd`: null for one that is not told. */
export function gitCall({ args, cwd }) {
  let at = cwd;
  let i = 0;
  for (; i < args.length && (args[i] === null || args[i].startsWith('-')); i += 1) {
    const a = args[i];
    if (a === '-C') { at = args[i + 1] && (at !== null || path.posix.isAbsolute(args[i + 1])) ? resolveAgainst(at, args[i + 1]) : null; i += 1; }
    else if (a === null || /^--(?:git-dir|work-tree)/.test(a)) { at = null; if (a && !a.includes('=')) i += 1; }
    else if (GLOBAL_WITH_VALUE.has(a)) i += 1;
  }
  return args[i] ? { sub: args[i], args: args.slice(i + 1).map((a) => a ?? ''), cwd: at } : null;
}

const WHOLE = new Set(['.', './', ':/', ':', '*', ':/*', './*']);
const pathsOf = (args) => (args.includes('--') ? args.slice(args.indexOf('--') + 1) : args.filter((a) => !a.startsWith('-')));
const wholeTree = (args) => pathsOf(args).some((p) => WHOLE.has(p));

/** The key of DISCARD_WHY for what this call of git can throw away, or null. */
export function discards({ sub, args }) {
  step(args.length);
  if (sub === 'worktree') return args[0] === 'remove' && has(args, 'f', '--force', 3) ? 'worktree' : null;
  if (sub === 'branch') {
    if (has(args, 'r', '--remotes')) return null; // a copy of what the remote has
    return has(args, 'D', '-D') || (has(args, 'd', '--delete', 5) && has(args, 'f', '--force')) ? 'branch' : null;
  }
  if (sub === 'checkout') return !has(args, 'pbB', '--patch') && !args.includes('--orphan') && wholeTree(args) ? 'tree' : null;
  if (sub === 'restore') {
    const stagedOnly = has(args, 'S', '--staged', 4) && !has(args, 'W', '--worktree', 3);
    return !has(args, 'p', '--patch') && !stagedOnly && wholeTree(args) ? 'tree' : null;
  }
  if (sub !== 'stash' || (args[0] && !args[0].startsWith('-') && !['push', 'save'].includes(args[0]))) return null;
  const narrow = args.includes('--') && !wholeTree(args);
  return !narrow && (has(args, 'ua', '--include-untracked') || args.includes('--all')) ? 'stash' : null;
}

/** The branch that `args` make, by the options that make one. */
const madeBranch = (args, option) => { const i = args.findIndex((a) => option.test(a)); return i === -1 ? undefined : args[i + 1] ?? ''; };

/** Follows the branches through one call: what an earlier command made or changed to counts for a later commit. */
class Branches {
  #on = new Map(); // by git folder: the branch, null when it is not told
  #made = new Map(); // by folder, null for one that is not told: the state of a checkout this call makes

  #copies = false; // the call makes a checkout whose branch is not told

  follow({ sub, args, cwd }) {
    const at = (p) => (cwd && p ? resolveAgainst(cwd, p) : cwd);
    if (sub === 'init') {
      const dir = at(args.find((a) => !a.startsWith('-')));
      // To run it again in a repository changes nothing.
      if (dir === null || !isFolder(path.join(dir, '.git'))) this.#made.set(dir, 'first');
    } else if (sub === 'worktree' && args[0] === 'add') {
      const name = madeBranch(args, /^-[bB]$/);
      if (name === undefined) this.#copies = true;
      else if (cwd) this.#made.set(at(args.slice(1).find((a) => !a.startsWith('-') && a !== name)), 'other');
    } else if (sub === 'clone') this.#copies = true;
    else if (sub === 'switch' || sub === 'checkout') this.#change(sub, args, cwd);
  }

  #change(sub, args, cwd) {
    const folders = cwd && path.isAbsolute(cwd) ? gitFolders(cwd) : null;
    if (!folders || args.includes('--')) return;
    const made = madeBranch(args, sub === 'switch' ? /^-[cC]$|^--(?:force-)?create$/ : /^-[bB]$/);
    const name = made ?? args.find((a) => !a.startsWith('-') || a === '-');
    if (name === undefined) return;
    if (name === '' || name === '-') this.#on.set(folders.own, null);
    else if (made !== undefined || knowsBranch(folders, name)) this.#on.set(folders.own, name);
  }

  /** Where a commit from `cwd` lands (lib/default-branch.mjs). */
  place(cwd) {
    if (this.#made.has(cwd)) return { state: this.#made.get(cwd) };
    // A folder that is not there yet belongs to the repository above it, unless the call makes a checkout.
    if (!cwd || !path.isAbsolute(cwd) || (this.#copies && !isFolder(cwd))) return { state: 'unknown' };
    const folders = gitFolders(cwd);
    if (!folders || !this.#on.has(folders.own)) return commitPlace(folders);
    const on = this.#on.get(folders.own);
    return on === null ? { state: 'unknown' } : commitPlace(folders, on);
  }
}

/** Options of `git commit` whose next word is their value. */
const COMMIT_VALUE = /^(?:-[A-Za-z]*[mFCct]|--(?:message|file|author|date|template|reuse-message|reedit-message|fixup|squash|trailer|cleanup|pathspec-from-file))$/;
/** `--dry-run` and the help, where they are options: not the text of a message, nor a file after `--`. */
const commitsNothing = (args) => (args.includes('--') ? args.slice(0, args.indexOf('--')) : args)
  .some((a, i, all) => /^(?:--dry-run|--help|-h)$/.test(a) && !COMMIT_VALUE.test(all[i - 1] ?? ''));

const REMOVERS = new Set(['rm', 'rmdir', 'rd', 'ri', 'del', 'erase', 'remove-item']);
const MOVERS = new Set(['mv', 'move', 'mi', 'move-item', 'ren', 'rni', 'rename-item']);
const same = (p) => (FOLD_CASE ? foldName(p) : p);

/** Does this command delete or move one of `roots`, or a folder above it? */
function takesAway({ name, args, cwd }, roots, seen, pwsh) {
  const into = MOVERS.has(name) ? targetFolders({ name, args, pwsh }) : [];
  const known = args.filter((a) => a !== null && !into.includes(a));
  const options = known.filter((a) => /^-./.test(a));
  const operands = known.filter((a) => !/^-./.test(a));
  const moves = MOVERS.has(name);
  if (!moves && !(REMOVERS.has(name) && options.some((o) => (pwsh ? /^-r/i : /^-[A-Za-z]*[rR]|^--recursive$/).test(o)))) return false;
  // The last word of a move is where to: moving something into the project takes nothing away.
  const taken = moves && !into.length ? operands.slice(0, args.at(-1) === null ? undefined : -1) : operands;
  // A folder named many times is looked up once.
  return [...new Set(taken)].some((t) => {
    if (!path.isAbsolute(t) && cwd === null) return false;
    const at = path.resolve(cwd ?? '/', t);
    // A link is removed itself, not what it points at: only the folder above it is followed.
    const place = same(path.join(realPlace(path.dirname(at), seen) ?? path.dirname(at), path.basename(at)));
    return roots.some((root) => root === place || root.startsWith(place.endsWith(path.sep) ? place : place + path.sep));
  });
}

/**
 * What a person is asked about `command`: `questions`, each `{ gate, why, level }` with the level `ask` or `deny`, one
 * per gate; `untold`, true when a commit was let pass because its branch could not be told; and `subjects`, the first
 * lines of the messages that the command tells.
 * `roots`: the folders that hold the project's state. `commitLevel`: `off`, `ask` or `deny`.
 * `typed`: the command as it was typed, with its line ends, where `command` is a reading of it.
 */
export function shellQuestions(command, { cwd, roots, commitLevel, pwsh = false, typed = command }) {
  // Also without quotes and escapes: `g"i"t` is git.
  if (!WORTH_READING.test(command) && !WORTH_READING.test(command.replace(/["'\\]/g, ''))) return { questions: [], untold: false, subjects: [] };
  const found = new Map();
  const seen = newPlaces();
  const real = roots.map((r) => same(realPlace(r, seen) ?? r));
  const branches = new Branches();
  let untold = false;
  let files = true; // nothing so far can have written a file, so the message in one is the one that is committed
  const commits = [];
  for (const placed of placedCommands(command, cwd, { pwsh })) {
    if (!found.has(REMOVAL) && takesAway(placed, real, seen, pwsh)) found.set(REMOVAL, { gate: REMOVAL, why: REMOVAL_WHY, level: 'ask' });
    const call = commandName(placed.name) === 'git' ? gitCall(placed) : null;
    files &&= !placed.writes?.length && (call ? gitWritesNoFile(call) : WRITES_NO_FILE.has(commandName(placed.name)));
    if (!call) continue;
    branches.follow(call);
    const lost = discards(call);
    if (lost && !found.has(DISCARD)) found.set(DISCARD, { gate: DISCARD, why: DISCARD_WHY[lost], level: 'ask' });
    if (call.sub !== 'commit' || commitsNothing(call.args)) continue;
    commits.push({ ...call, files });
    if (commitLevel === 'off' || found.has(COMMIT)) continue;
    const { state, branch } = branches.place(call.cwd);
    if (state === 'default') found.set(COMMIT, { gate: COMMIT, why: COMMIT_WHY(shownBranch(branch)), level: commitLevel });
    untold ||= state === 'unknown';
  }
  // With two commits, a here-document does not say which of them it belongs to.
  const text = commits.length === 1 ? typed : '';
  return { questions: [...found.values()], untold, subjects: commits.map(({ args, cwd: at, files: told }) => commitSubject({ args, command: text, cwd: at, files: told })).filter(Boolean) };
}

/** The name of a branch is text from outside: only its usual characters reach the message. */
const shownBranch = (name) => name.replace(/[^\w./-]/g, '?').slice(0, 80);
