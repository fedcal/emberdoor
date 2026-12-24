/**
 * What a long-lived process can learn about the git checkout it governs. Node standard library only.
 *
 * The MCP server resolves its project root once, when it starts, and no tool call carries the
 * caller's working directory. A session that works in a linked worktree (`git worktree add`) still
 * talks to a server governing the checkout the session was opened in, so `memory_write` wrote
 * there and numbered its facts from that checkout's own highest id, colliding with facts the
 * worktree's branch already held (issue #160).
 *
 * The server CAN know: its root, the branch checked out there, and the other checkouts of the
 * same repository on this machine with the fact ids they hold. It CANNOT know which of them the
 * caller means, nor what a branch that is checked out nowhere contains. Everything here fails
 * soft: no git, not a repository or a slow git gives `{ git: false }` and never blocks a write.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findProgram } from '../scripts/win-spawn.mjs';

const GIT_TIMEOUT_MS = 3000;

function realOf(p) { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }

/** Parse `git worktree list --porcelain`: one block per checkout, blank-line separated. */
export function parseWorktreeList(out) {
  const list = [];
  for (const block of String(out).split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/).filter(Boolean);
    const wt = lines.find((l) => l.startsWith('worktree '));
    if (!wt) continue;
    const branch = lines.find((l) => l.startsWith('branch '));
    list.push({
      path: wt.slice('worktree '.length),
      branch: branch ? branch.slice('branch '.length).replace(/^refs\/heads\//, '') : null,
      detached: lines.includes('detached'),
      bare: lines.includes('bare'),
    });
  }
  return list;
}

/**
 * `{ git, root, branch, others }`: the branch checked out at `root` and every OTHER checkout of
 * the same repository, as `{ path, branch }` with real paths. `git: false` when git could not say.
 */
export function checkoutInfo(root, { timeoutMs = GIT_TIMEOUT_MS } = {}) {
  const here = realOf(root);
  let out;
  try {
    out = execFileSync(findProgram('git', { avoid: root }), ['-C', root, 'worktree', 'list', '--porcelain'],
      { encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  } catch {
    return { git: false, root: here, branch: null, others: [] };
  }
  const all = parseWorktreeList(out).filter((w) => !w.bare).map((w) => ({ ...w, path: realOf(w.path) }));
  // The governing checkout is the worktree that contains `root` (root may be a directory below it).
  const inside = (w) => here === w.path || here.startsWith(w.path + path.sep);
  const mine = all.filter(inside).sort((a, b) => b.path.length - a.path.length)[0] ?? null;
  return {
    git: true,
    root: here,
    branch: mine ? (mine.branch ?? '(detached HEAD)') : null,
    others: all.filter((w) => w !== mine).map((w) => ({ path: w.path, branch: w.branch ?? '(detached HEAD)' })),
  };
}

/** The highest `fact-NNNN` number stored under `<dir>/.foundry/memory/facts`, 0 when there is none. */
export function highestFactNumber(dir) {
  let names = [];
  try { names = fs.readdirSync(path.join(dir, '.foundry', 'memory', 'facts')); } catch { return 0; }
  return names.reduce((max, f) => { const m = /^fact-(\d+)\.md$/.exec(f); return m ? Math.max(max, Number(m[1])) : max; }, 0);
}
