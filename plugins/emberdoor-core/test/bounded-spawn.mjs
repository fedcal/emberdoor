/**
 * `node:child_process` with a time limit, for the tests that start hooks and scripts.
 *
 * A child that never ends would hold a test for ever: the sync calls cannot be interrupted by
 * `--test-timeout`. A call that names no `timeout` gets one, with SIGKILL, and reaching it is an
 * ERROR, never a result: `spawnSync` alone would hand back empty output, which a test reads as
 * "no opinion".
 */
import * as cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CHILD_LIMIT_MS = 180_000;
/**
 * A child runs as in a session with a person present, on every machine: without that sign the gates ask more
 * (lib/unattended/presence.mjs). A test about its absence passes the variable itself, empty.
 */
const attended = (env = process.env) => ({ ...env, CLAUDE_CODE_SESSION_ATTENDED: env.CLAUDE_CODE_SESSION_ATTENDED ?? '1' });
const limited = (options = {}) => ({ timeout: CHILD_LIMIT_MS, killSignal: 'SIGKILL', ...options, env: attended(options.env) });
const overdue = (command, args) => new Error(`child process still running at its time limit, killed: ${command} ${args.join(' ').slice(0, 300)}`);

/**
 * On macOS a sync call that sends more than one socket buffer (64 KiB) to the child sometimes leaves
 * the child asleep in `read` with the buffer full, for ever (measured on macOS 27.3 with Node 26.13.1:
 * 12 of 1,975 runs with a child that only reads; none of 7,117 started with the async `spawn`). There
 * a large input is given as a file; elsewhere it stays a pipe.
 */
export const PIPE_SAFE_BYTES = 32 * 1024;
export const viaFile = (input, stdio, platform = process.platform) =>
  platform === 'darwin' && stdio === undefined && input !== undefined && Buffer.byteLength(input) > PIPE_SAFE_BYTES;

function withInput(options, call) {
  if (!viaFile(options.input, options.stdio)) return call(options);
  const { input, ...rest } = options;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-stdin-'));
  const file = path.join(dir, 'input');
  let fd;
  try {
    fs.writeFileSync(file, input);
    fd = fs.openSync(file, 'r');
    return call({ ...rest, stdio: [fd, 'pipe', 'pipe'] });
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function spawnSync(command, args = [], options = {}) {
  const r = withInput(options, (o) => cp.spawnSync(command, args, limited(o)));
  if (options.timeout === undefined && r.error?.code === 'ETIMEDOUT') throw overdue(command, args);
  return r;
}

// Throws by itself at the limit (ETIMEDOUT).
export function execFileSync(command, args = [], options = {}) {
  return withInput(options, (o) => cp.execFileSync(command, args, limited(o)));
}

export function spawn(command, args = [], options = {}) {
  const child = cp.spawn(command, args, { ...options, env: attended(options.env) });
  if (options.timeout !== undefined) return child;
  const timer = setTimeout(() => {
    child.kill('SIGKILL');
    throw overdue(command, args);
  }, CHILD_LIMIT_MS);
  child.on('exit', () => clearTimeout(timer));
  child.on('error', () => clearTimeout(timer));
  return child;
}
