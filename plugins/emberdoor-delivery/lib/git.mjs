/**
 * git, started with a list of arguments and never with a shell line. Node standard library only.
 *
 *   createGit({ root, env, spawn }) -> git(args, { input, env, timeoutMs }) -> { ok, status, out }
 *
 * `out` is a Buffer. What git writes on its error output is never returned: it can hold the address of
 * the remote, and an address can hold a credential. The caller says in its own words what failed.
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const MAX_OUTPUT = 256 * 1024 * 1024;
export const LOCAL_MS = 60_000;
export const NETWORK_MS = 120_000;
/** Set when a hook of git started this process: they would point at another repository or index. */
const INHERITED = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_PREFIX', 'GIT_COMMON_DIR'];

export function createGit({ root, env = process.env, spawn = spawnSync }) {
  const base = Object.fromEntries(Object.entries(env).filter(([k]) => !INHERITED.includes(k.toUpperCase())));
  const quiet = { LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_OPTIONAL_LOCKS: '0' };
  return (args, { input, env: extra = {}, timeoutMs = LOCAL_MS } = {}) => {
    // Windows looks for the program in the current directory first: it must not be the project's.
    const r = spawn('git', ['-C', root, ...args], {
      cwd: path.dirname(process.execPath), env: { ...base, ...quiet, ...extra }, input: input ?? '', timeout: timeoutMs, maxBuffer: MAX_OUTPUT, windowsHide: true,
    });
    return { ok: !r.error && r.status === 0, status: r.error ? null : r.status, out: r.stdout ?? Buffer.alloc(0) };
  };
}
