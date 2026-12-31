/**
 * Files an isolated subagent wrote outside its worktree (ROADMAP M101; seen on 2026-12-08, when
 * agents dispatched with `isolation: worktree` wrote in the main checkout and nobody was told).
 *
 * The runtime puts such an agent in `<main checkout>/.claude/worktrees/agent-<agent id>` (observed on
 * 2.1.358). An agent with a linked worktree of that name is isolated, wherever it is working now.
 * Its write tools and the write targets of its shell commands are looked at, and a file outside the
 * worktree is reported when it is there and was changed in the last RECENT_MS: a write that was
 * refused changed nothing. The temporary folders of the system are nobody's checkout and are left out.
 *
 * Not seen: a deletion, a write by a program whose command names no file, a name built at run time.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gatePolicy, paths, projectRoot } from '../emberdoor.mjs';
import { readInside } from '../safe-write.mjs';
import { judgeShellWrites } from '../shell-writes.mjs';
import { SLUG } from './run.mjs';
import { mainCheckout } from './stops.mjs';

export const RECENT_MS = 10 * 60_000;
export const ESCAPES_FILE = 'worktree-escapes.jsonl';
const MAX_LISTED = 20;

const real = (p) => { try { return fs.realpathSync.native(p); } catch { return null; } };
const inside = (dir, file) => { const rel = path.relative(dir, file); return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel)); };

/** The worktree the runtime made for this agent, or null when it is not isolated. */
export function worktreeOf(agentId, cwd) {
  if (!SLUG.test(agentId ?? '')) return null;
  const main = mainCheckout(projectRoot(cwd));
  const own = path.join(main, '.claude', 'worktrees', `agent-${agentId}`);
  return fs.existsSync(path.join(own, '.git')) && real(mainCheckout(own)) === real(main) ? real(own) : null;
}

function shellTargets(command, cwd, dialect) {
  const policy = gatePolicy(cwd);
  if (!policy) return [];
  return judgeShellWrites(command, { policy, stateRoot: projectRoot(cwd), cwd, dialect, watched: () => 'target' }).watched.map((w) => w.target);
}

/** The files the calls of one turn were asked to write. */
export function targetsOf(calls, cwd) {
  return calls.flatMap((call) => {
    const input = call?.tool_input && typeof call.tool_input === 'object' ? call.tool_input : {};
    const file = input.file_path ?? input.notebook_path;
    if (['Write', 'Edit', 'NotebookEdit'].includes(call?.tool_name)) return typeof file === 'string' && file ? [path.resolve(cwd, file)] : [];
    if (typeof input.command !== 'string') return [];
    try {
      if (call.tool_name === 'Bash') return shellTargets(input.command, cwd, 'bash');
      if (call.tool_name === 'PowerShell') return shellTargets(input.command, cwd, 'powershell');
    } catch { /* a command that cannot be read names nothing */ }
    return [];
  });
}

const temporary = () => [os.tmpdir(), '/tmp', '/dev'].map(real).filter(Boolean);

/** `{ worktree, files }`: what the calls changed outside the agent's worktree, or null when nothing. */
export function escapesOf({ agentId, cwd, calls, now = Date.now() }) {
  if (!Array.isArray(calls) || !calls.length || typeof cwd !== 'string') return null;
  const worktree = worktreeOf(agentId, cwd);
  if (!worktree) return null;
  const allowed = [worktree, ...temporary().filter((t) => !inside(t, worktree))];
  const files = [...new Set(targetsOf(calls, cwd).map(real).filter(Boolean))].filter((file) => {
    if (allowed.some((dir) => inside(dir, file))) return false;
    try { const st = fs.statSync(file); return st.isFile() && now - st.mtimeMs < RECENT_MS; } catch { return false; }
  });
  return files.length ? { worktree, files: files.slice(0, MAX_LISTED) } : null;
}

/** Every escape recorded in the project, for the report: `[{ agent, agentId, worktree, file }]`. */
export function recordedEscapes(root) {
  const { scratch } = paths(root);
  let sessions;
  try { sessions = fs.readdirSync(scratch, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { return []; }
  const seen = new Set();
  return sessions.flatMap((d) => (readInside(root, path.join(scratch, d.name, ESCAPES_FILE)) ?? '').split('\n')).flatMap((line) => {
    let e;
    try { e = JSON.parse(line); } catch { return []; }
    if (!e || typeof e.worktree !== 'string' || typeof e.file !== 'string') return [];
    const key = `${e.agentId}\n${e.file}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ agent: String(e.agent ?? ''), agentId: String(e.agentId ?? ''), worktree: e.worktree, file: e.file }];
  });
}
