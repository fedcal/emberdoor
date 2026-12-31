/**
 * Which branch a commit in a folder lands on, and whether it is the one the repository shares by default. Read from
 * git's own files: no program is started (lib/safe-git.mjs says why), and nothing is written.
 *
 * The answer comes from the repository, not from the name alone. The HEAD of a remote names its default branch: `git
 * clone` records it. Where a remote has no such record, a branch called `main` or `master` that this remote has counts.
 * With neither, nothing tells which branch is the default, and the answer says so: `unknown`.
 * Node standard library only.
 */
import { stepDisk } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { isPlain, readPlain } from './safe-write.mjs';

const MAX_LEVELS = 64;
const MAX_REMOTES = 32;
const USUAL = ['main', 'master'];
const BRANCH = /^ref: refs\/heads\/(\S+)\s*$/;

const read = (file) => { stepDisk(); try { return isPlain(file) ? readPlain(file) : null; } catch { return null; } };
const isThere = (file) => { stepDisk(); return fs.existsSync(file); };
export const isFolder = (dir) => { stepDisk(); try { return fs.statSync(dir).isDirectory(); } catch { return false; } };

/** The git folder of the checkout that holds `dir`, and the one all its worktrees share; null outside a repository. */
export function gitFolders(dir) {
  let at = path.resolve(dir);
  for (let i = 0; i < MAX_LEVELS; i += 1) {
    const dot = path.join(at, '.git');
    if (isFolder(dot)) return { own: dot, shared: dot };
    const linked = /^gitdir:\s*(.+?)\s*$/m.exec(read(dot) ?? '')?.[1];
    if (linked) {
      const own = path.resolve(at, linked);
      const common = read(path.join(own, 'commondir'));
      return { own, shared: common === null ? own : path.resolve(own, common.trim()) };
    }
    const up = path.dirname(at);
    if (up === at) return null;
    at = up;
  }
  return null;
}

/** true, false, or null when the list of packed references is there and cannot be read. */
function hasRef({ shared }, ref) {
  if (read(path.join(shared, ...ref.split('/'))) !== null) return true;
  const list = path.join(shared, 'packed-refs');
  const packed = read(list);
  if (packed === null) return isThere(list) ? null : false;
  return packed.includes(` ${ref}\n`);
}

function remotesOf({ shared }) {
  const loose = path.join(shared, 'refs', 'remotes');
  stepDisk();
  let names = [];
  try { names = fs.readdirSync(loose); } catch { /* none, or all packed */ }
  const declared = [...(read(path.join(shared, 'config')) ?? '').matchAll(/^\s*\[remote "([^"\n]+)"\]/gm)].map((m) => m[1]);
  return [...new Set([...names, ...declared])].filter((n) => !n.split(/[\\/]/).includes('..')).slice(0, MAX_REMOTES);
}

/** The default branches of the repository's remotes; empty when nothing tells. */
export function defaultBranches(folders) {
  return [...new Set(remotesOf(folders).flatMap((remote) => {
    const head = /^ref: refs\/remotes\/(\S+)\s*$/.exec(read(path.join(folders.shared, 'refs', 'remotes', remote, 'HEAD')) ?? '')?.[1];
    if (head?.startsWith(`${remote}/`)) return [head.slice(remote.length + 1)];
    return USUAL.filter((name) => hasRef(folders, `refs/remotes/${remote}/${name}`) === true);
  }))];
}

/** Does the repository, or one of its remotes, have a branch of that name? */
export const knowsBranch = (folders, name) => hasRef(folders, `refs/heads/${name}`) === true
  || remotesOf(folders).some((remote) => hasRef(folders, `refs/remotes/${remote}/${name}`) === true);

/**
 * Where a commit lands. `state`: `default`; `other`, another branch; `first`, a branch with no commit yet; `none`, no
 * repository or no branch checked out; `unknown`, the files do not tell which branch is the default one.
 * `on`: the branch, when an earlier command of the same call changed it.
 */
export function commitPlace(folders, on = null) {
  const head = folders && read(path.join(folders.own, 'HEAD'));
  if (!head) return { state: 'none' };
  const branch = on ?? BRANCH.exec(head)?.[1];
  if (!branch) return { state: 'none' };
  if (isFolder(path.join(folders.shared, 'reftable'))) return { state: 'unknown' };
  const there = on ? true : hasRef(folders, `refs/heads/${branch}`);
  if (there === false) return { state: 'first', branch };
  const shared = defaultBranches(folders);
  if (there === null || !shared.length) return { state: 'unknown', branch };
  return { state: shared.includes(branch) ? 'default' : 'other', branch };
}
