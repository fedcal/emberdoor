/**
 * Files that `git worktree remove` would delete for good (REQ-CMP-003, gate `worktree-files`). git refuses, without
 * `--force`, when a worktree holds a new file that it does not ignore; it says nothing about the ignored ones, such as a
 * local `.env`, notes or the output of another session. Here both are looked for, on the disk, before the command runs.
 *
 * Folders that a tool fills again from what is committed are left out, and so are Emberdoor's own records of a session.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { timeLeft } from './judge-budget.mjs';
import { oneLine } from './emberdoor.mjs';
import { runGit } from './safe-git.mjs';
import { gitCall } from './shell-questions.mjs';
import { commandName } from './shell-tokens.mjs';
import { STATE_DIRS } from './names.mjs';
import { shown } from './write-rules.mjs';

export const WORKTREE_FILES = 'worktree-files';
/** What a package manager or a test runner makes again. A build folder is not here: it can hold a result nobody else has. */
export const MADE_AGAIN = Object.freeze(['node_modules/', '__pycache__/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/', '.DS_Store']);
const OWN_RECORDS = new RegExp(`^(?:${STATE_DIRS.map((d) => d.replace('.', '\\.')).join('|')})/(?:metrics/|scratch/[^/]+/read-ledger\\.txt$)`);
const LISTED = 10;

/** The files of the worktree at `dir` that are in no commit and not in its index: names, or null when git cannot say. */
export function neverCommitted(dir) {
  try {
    const out = runGit(dir, ['ls-files', '--others', '-z', ...MADE_AGAIN.map((p) => `--exclude=${p}`)], { timeoutMs: Math.max(200, Math.min(4000, timeLeft() - 300)), maxBuffer: 64 * 1024 * 1024 });
    return out.split('\0').filter((f) => f && !OWN_RECORDS.test(f));
  } catch { return null; }
}

/** `{ dir, files }` for the first `git worktree remove` of the command that would delete such files, else null. */
export function worktreeLoss(command, placed) {
  if (!/worktree/.test(command.replace(/["'\\]/g, ''))) return null;
  for (const at of placed()) {
    if (commandName(at.name) !== 'git') continue;
    const call = gitCall(at);
    if (call?.sub !== 'worktree' || call.args[0] !== 'remove') continue;
    const name = call.args.slice(1).find((a) => a && !a.startsWith('-'));
    if (!name || (!call.cwd && !path.isAbsolute(name))) continue;
    const dir = path.resolve(call.cwd ?? '/', name);
    // A linked worktree has a FILE named .git. Anything else git refuses by itself.
    try { if (!fs.lstatSync(path.join(dir, '.git')).isFile()) continue; } catch { continue; }
    const files = neverCommitted(dir);
    if (files === null || files.length) return { dir: name, files };
  }
  return null;
}

export const WORKTREE_WHY = ({ files }) => (files === null
  ? 'It removes a worktree, and Emberdoor could not list the files there that are in no commit. Look at them with `git -C <worktree> status --ignored` first.'
  : `It removes a worktree that holds ${files.length} file${files.length === 1 ? '' : 's'} never committed, and nothing brings them back: ${files.slice(0, LISTED).map((f) => `\`${oneLine(shown(f)).slice(0, 200)}\``).join(', ')}${files.length > LISTED ? ` and ${files.length - LISTED} more` : ''}. Commit them on a branch or copy them out of the worktree, or delete by name the ones that are not needed; then remove the worktree.`);
