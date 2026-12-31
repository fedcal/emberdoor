/**
 * Would git carry this file? An ignore rule does nothing for a file that git already tracks: `git commit -a` takes it.
 */
import path from 'node:path';
import { runGit } from '../safe-git.mjs';

/**
 * `{ state, name }`, `name` being the path from the project folder. `state` is `tracked`, `ignored`, `open` (neither,
 * so the next `git add` takes it) or `unknown`: git is missing, or finds no repository it can read here.
 */
export function carriedByGit(root, file) {
  const name = path.relative(root, file).split(path.sep).join('/');
  const ask = (...args) => runGit(root, [...args, '--', name]);
  try {
    if (ask('ls-files', '--cached') !== '') return { state: 'tracked', name };
  } catch { return { state: 'unknown', name }; }
  try { ask('check-ignore', '--quiet'); return { state: 'ignored', name }; } catch (err) {
    return { state: err.status === 1 ? 'open' : 'unknown', name };
  }
}
