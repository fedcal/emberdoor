/** What git takes of this project: asked before a private file is written, because an ignore rule does not cover a file git already tracks. */
import fs from 'node:fs';
import path from 'node:path';
import { runGit } from './safe-git.mjs';
import { CouldNotMeasure } from './scope.mjs';

/** Is there a repository here or above? Asked of the disk, so that a git that fails is not taken for "no repository". */
function inRepository(root) {
  for (let dir = fs.realpathSync(root); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return true;
    if (path.dirname(dir) === dir) return false;
  }
}

/** The files under `dir` that git tracks, none outside a repository. Throws when git cannot say. */
export function trackedIn(root, dir) {
  if (!inRepository(root)) return [];
  try { return runGit(root, ['ls-files', '-z', '--', dir]).split('\0').filter(Boolean); } catch { throw new CouldNotMeasure(`nothing was sent: git could not say whether it tracks files in ${dir}`); }
}

/** Would git leave this file out of a commit? True outside a repository, false when git cannot say. */
export function isIgnored(root, file) {
  if (!inRepository(root)) return true;
  try { runGit(root, ['check-ignore', '-q', '--', file]); return true; } catch { return false; }
}
