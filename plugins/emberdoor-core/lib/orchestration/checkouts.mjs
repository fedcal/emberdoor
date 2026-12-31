/**
 * What was committed in the checkouts of a repository, and in the repositories nested in them (ROADMAP M101).
 *
 * Git keeps a log of every move of a checkout's HEAD. It tells a commit that was made there from one that was only
 * pulled in, and it still names one that was thrown away. Only ids, times and the kind of the move are read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runGit } from '../safe-git.mjs';

const ROW = /^([0-9a-f]{40,64}) ([0-9a-f]{40,64}) [^\t]*> (\d+) [+-]\d{4}(?:\t(.*))?$/;
const MADE = /^(?:commit|cherry-pick|revert|am)\b|^[^:]*: Merge made by /;
const MAX_FOLDERS = 10_000;
const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
const text = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };

/** The moves of one HEAD: `{ old, id, time, made, amend, copied, rebase }`, or null when no log is kept. */
function movesOf(gitDir) {
  const log = text(path.join(gitDir, 'logs', 'HEAD'));
  return log === null ? null : log.split('\n').flatMap((l) => {
    const m = ROW.exec(l);
    const what = m?.[4] ?? '';
    return m ? [{ old: m[1], id: m[2], time: Number(m[3]) * 1000, made: MADE.test(what), amend: what.startsWith('commit (amend)'), copied: /^(?:cherry-pick|am|commit \(cherry-pick\))/.test(what), rebase: what.startsWith('rebase') }] : [];
  });
}

/** The folder all checkouts of the repository share. Throws outside a repository. */
export const commonDir = (cwd) => real(path.resolve(cwd, runGit(cwd, ['rev-parse', '--git-common-dir'], { timeoutMs: 5000 }).trim()));

/** `{ complete, moves }` of all the checkouts there are; `where` is the folder of the checkout, null for the main one. */
export function movesIn(common) {
  let names = [];
  try { names = fs.readdirSync(path.join(common, 'worktrees')); } catch { /* there is only the main one */ }
  const all = [{ where: null, dir: common }, ...names.map((n) => {
    const dir = path.join(common, 'worktrees', n);
    return { where: real(path.dirname(text(path.join(dir, 'gitdir'))?.trim() || dir)), dir };
  })].map((c) => ({ ...c, moves: movesOf(c.dir) }));
  return { complete: all.every((c) => c.moves !== null), moves: all.flatMap((c) => (c.moves ?? []).map((m) => ({ ...m, where: c.where }))) };
}

/** The git folder a `.git` belongs to, whether it is a folder or a file that names one. */
function gitDirOf(dir) {
  const own = path.join(dir, '.git');
  const named = /^gitdir:\s*(.+?)\s*$/m.exec(text(own) ?? '')?.[1];
  return named ? path.resolve(dir, named) : own;
}

/**
 * Was a commit made, at a moment `during` accepts, in another repository inside `top`? Also true when there are too
 * many folders to look at: then nobody can tell. `node_modules` is not looked at.
 */
export function nestedCommit(top, common, during) {
  let level = [top];
  for (let seen = 0; level.length;) {
    const next = [];
    for (const dir of level) {
      if ((seen += 1) > MAX_FOLDERS) return true;
      let entries;
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
      if (dir !== top && entries.some((e) => e.name === '.git')) {
        const git = gitDirOf(dir);
        const shared = real(path.resolve(git, text(path.join(git, 'commondir'))?.trim() ?? '.'));
        if (shared === common) continue; // another checkout of this repository
        const moves = movesOf(git);
        if (moves?.some((m) => m.made && during(m.time))) return true;
      }
      next.push(...entries.filter((e) => e.isDirectory() && e.name !== '.git' && e.name !== 'node_modules').map((e) => path.join(dir, e.name)));
    }
    level = next;
  }
  return false;
}

export { real as realFolder };
