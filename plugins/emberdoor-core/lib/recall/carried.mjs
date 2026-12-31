/**
 * Would git carry this file? An ignore rule does nothing for a file that git already tracks: `git commit -a` takes it.
 * The state folder may be a repository of its own inside the one of the project, and then either can hold the file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runGit } from '../safe-git.mjs';

const slashes = (p) => p.split(path.sep).join('/');
const tracks = (dir, file) => runGit(dir, ['ls-files', '--cached', '--', slashes(path.relative(dir, file))]) !== '';

/** The folder of `file`, or the nearest one above it that is there. */
function nearest(file) {
  let dir = path.dirname(file);
  while (!fs.existsSync(dir)) dir = path.dirname(dir);
  return dir;
}

/**
 * `{ state, name, untrack }`, `name` being the path from the project folder. `state` is `tracked`, `ignored`, `open` (neither,
 * so the next `git add` takes it) or `unknown`: git is missing, or finds no repository it can read here. `untrack` is
 * the command, for the project folder, that makes git let a tracked file go.
 */
export function carriedByGit(root, file) {
  const name = slashes(path.relative(root, file));
  try { if (tracks(root, file)) return { state: 'tracked', name, untrack: `git rm --cached -- ${name}` }; } catch { /* the folder of the file decides */ }
  const own = nearest(file);
  const within = slashes(path.relative(own, file));
  try {
    if (tracks(own, file)) return { state: 'tracked', name, untrack: `git -C ${slashes(path.relative(root, own))} rm --cached -- ${within}` };
  } catch { return { state: 'unknown', name }; }
  try { runGit(own, ['check-ignore', '--quiet', '--', within]); return { state: 'ignored', name }; } catch (err) {
    return { state: err.status === 1 ? 'open' : 'unknown', name };
  }
}
