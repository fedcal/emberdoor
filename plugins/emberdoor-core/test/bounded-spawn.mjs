/**
 * `node:child_process` with a time limit, for the tests that start hooks and scripts.
 *
 * A child that never ends would hold a test for ever: the sync calls cannot be interrupted by
 * `--test-timeout`. A call that names no `timeout` gets one, with SIGKILL, and reaching it is an
 * ERROR, never a result: `spawnSync` alone would hand back empty output, which a test reads as
 * "no opinion".
 */
import * as cp from 'node:child_process';

export const CHILD_LIMIT_MS = 180_000;
const limited = (options = {}) => ({ timeout: CHILD_LIMIT_MS, killSignal: 'SIGKILL', ...options });
const overdue = (command, args) => new Error(`child process still running at its time limit, killed: ${command} ${args.join(' ').slice(0, 300)}`);

export function spawnSync(command, args = [], options = {}) {
  const r = cp.spawnSync(command, args, limited(options));
  if (options.timeout === undefined && r.error?.code === 'ETIMEDOUT') throw overdue(command, args);
  return r;
}

// Throws by itself at the limit (ETIMEDOUT).
export function execFileSync(command, args = [], options = {}) {
  return cp.execFileSync(command, args, limited(options));
}

export function spawn(command, args = [], options = {}) {
  const child = cp.spawn(command, args, options);
  if (options.timeout !== undefined) return child;
  const timer = setTimeout(() => {
    child.kill('SIGKILL');
    throw overdue(command, args);
  }, CHILD_LIMIT_MS);
  child.on('exit', () => clearTimeout(timer));
  child.on('error', () => clearTimeout(timer));
  return child;
}
