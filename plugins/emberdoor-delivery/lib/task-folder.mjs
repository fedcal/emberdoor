/**
 * The folder of one task. Node standard library only. The one place of this plugin, beside the record, that writes and removes files.
 *
 *   makeFolder({ root, kernel, git }, folder, mark) -> { status: 'made' | 'there', path } | { status: 'refused', reason }
 *   removeFolder(same, folder, mark)                -> { status: 'removed' | 'absent', path } | { status: 'refused', reason }
 *
 *   folderNow(same, folder, mark)                   -> { status: 'there' | 'absent', path } | { status: 'refused', reason }   it changes nothing
 *
 *   signWorktree({ root, git }, item, mark)         -> boolean   say that the worktree at `root` is of this task, when its branch is
 *   isSigned({ root, git }, mark)                   -> boolean
 *
 * The sign of a worktree is a file in the folder that git keeps for that worktree, so it is in no commit and goes with it.
 *
 * A folder is ours when it holds the file that says so, with the name of this task. One that a person made, or that another task has, is
 * neither used nor removed, and so is one that git follows files in. No part of the way there may be a link: it could lead anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import { itemIn } from './ids.mjs';

const NOTE = '.emberdoor-task';
const SIGN = 'emberdoor-task';
const refused = (reason) => ({ status: 'refused', reason });

/** Whether something on the way from `root` is not a real folder. What is not there yet is no problem. */
function isBlocked(root, parts) {
  return parts.some((_, i) => {
    const st = fs.lstatSync(path.join(root, ...parts.slice(0, i + 1)), { throwIfNoEntry: false });
    return st !== undefined && !st.isDirectory();
  });
}

export function folderNow({ root, kernel, git }, folder, mark) {
  const parts = folder.split('/').filter((p) => p && p !== '.');
  const at = path.join(root, ...parts);
  if (isBlocked(root, parts)) return refused(`on the way to ${folder} there is a link or a file, so it is left alone`);
  if (path.relative(root, at) === '' || parts.some((part) => part.toLowerCase() === '.git')) return refused(`${folder} cannot be the folder of a task`);
  const followed = git(['ls-files', '-z', '--', folder]);
  if (!followed.ok) return refused('git could not say whether it follows files there');
  if (followed.out.length) return refused(`git follows files in ${folder}, so it is not a throwaway folder`);
  if (!fs.existsSync(at)) return { status: 'absent', path: at };
  const note = kernel.readInside(root, path.join(at, NOTE));
  return note === `${mark}\n` ? { status: 'there', path: at } : refused(`${folder} is there, and it was not made for this task: look at it, and remove it by hand`);
}

export function makeFolder(ctx, folder, mark) {
  const seen = folderNow(ctx, folder, mark);
  if (seen.status !== 'absent') return seen;
  fs.mkdirSync(seen.path, { recursive: true });
  fs.writeFileSync(path.join(seen.path, NOTE), `${mark}\n`, { flag: 'wx' });
  return { status: 'made', path: seen.path };
}

export function removeFolder(ctx, folder, mark) {
  const seen = folderNow(ctx, folder, mark);
  if (seen.status !== 'there') return seen;
  fs.rmSync(seen.path, { recursive: true, maxRetries: 5 });
  return { status: 'removed', path: seen.path };
}

/** The folder that git keeps for this worktree, or null for the clone itself and where git cannot say. */
function ownFolder({ root, git }) {
  const [own, shared] = ['--git-dir', '--git-common-dir'].map((what) => { const r = git(['rev-parse', what]); return r.ok ? path.resolve(root, r.out.toString('utf8').replace(/\r?\n$/, '')) : null; });
  return own && shared && own !== shared ? own : null;
}
const signAt = (folder) => { try { return fs.readFileSync(path.join(folder, SIGN), 'utf8'); } catch { return null; } };

export function signWorktree(ctx, item, mark) {
  const own = ownFolder(ctx);
  const branch = ctx.git(['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (!own || !branch.ok || itemIn(branch.out.toString('utf8').trim()) !== item) return false;
  if (signAt(own) !== null) return signAt(own) === `${mark}\n`;
  fs.writeFileSync(path.join(own, SIGN), `${mark}\n`, { flag: 'wx' });
  return true;
}
export function isSigned(ctx, mark) {
  const own = ownFolder(ctx);
  return own !== null && signAt(own) === `${mark}\n`;
}
