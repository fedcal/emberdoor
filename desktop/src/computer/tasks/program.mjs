/**
 * Starts a program of the person that uses the network or may change something outside: when it is ended, what it started ends
 * with it. What it is given goes through its standard input, where no other program reads it, and whoever started it learns its
 * number and sees it end. src/computer/run.mjs has none of these, because what it starts only reads on this computer.
 *
 * `runProgram` is called as `run` is, and answers the same and `program`, so whoever starts git over the network can use it in its
 * place. `ownWriter` also finds the program, as src/computer/own-program.mjs does: never one of the project, never in its folder.
 */
import { spawn } from 'node:child_process';
import { ownProgram } from '../own-program.mjs';

const MAX_OUTPUT = 8 * 1024 * 1024;
const STOPPED = 'stopped';
/** `program` is null when nothing was started: only then is it certain that nothing left the computer. */
const NOT_STARTED = (reason) => ({ code: null, stdout: '', stderr: '', reason, program: null });
/** git sends through a program of its own, which goes on when only git is ended. In a group both end. Windows has no such group. */
const IN_GROUP = process.platform !== 'win32';
function endAll(child) {
  if (!IN_GROUP) child.kill('SIGKILL');
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
  // One that left the group is not ended, and may hold the output open: nobody waits for it.
  child.stdout.destroy();
  child.stderr.destroy();
}

/**
 * `{ code, stdout, stderr, reason, program }`, when the program has ended and its output is closed. After `timeoutMs`, with more
 * output than is looked at (`too-much`), or when `signal` is raised, it is ended and the answer comes at once, whatever still
 * holds the output: `code` is null, `reason` says why, and what it had sent by then is not known.
 */
export function runProgram(file, args, { cwd, env, timeoutMs, input = '', started = () => {}, signal }) {
  if (signal?.aborted) return Promise.resolve(NOT_STARTED(STOPPED));
  return new Promise((resolve) => {
    let child;
    try { child = spawn(file, args, { cwd, env, shell: false, windowsHide: true, stdio: 'pipe', detached: IN_GROUP }); } catch (error) { resolve(NOT_STARTED(String(error.code))); return; }
    const said = { stdout: [], stderr: [] };
    let size = 0;
    let reason = null;
    const end = (why) => { reason ??= why; endAll(child); };
    const clock = setTimeout(end, timeoutMs, 'timeout');
    const leave = () => end(STOPPED);
    signal?.addEventListener('abort', leave, { once: true });
    const answer = (given) => { clearTimeout(clock); signal?.removeEventListener('abort', leave); resolve(given); };
    for (const name of ['stdout', 'stderr']) {
      child[name].on('data', (part) => { size += part.length; if (size > MAX_OUTPUT) end('too-much'); else said[name].push(part); });
    }
    const textOf = (name) => Buffer.concat(said[name]).toString('utf8');
    child.once('error', (error) => { if (child.pid === undefined) answer(NOT_STARTED(String(error.code))); });
    child.once('close', (code) => { if (child.pid !== undefined) answer({ code: reason === null ? code : null, stdout: textOf('stdout'), stderr: textOf('stderr'), reason: reason ?? (code === null ? STOPPED : null), program: child.pid }); });
    // One that ends before it has read everything closes this side: how it ended says the rest.
    child.stdin.on('error', () => {});
    if (child.pid !== undefined) started(child.pid);
    child.stdin.end(input);
  });
}

/** Whether a program with this number is there. One of somebody else counts: it cannot be ours, and to wait is the safe side. */
export function isRunning(program) {
  try { process.kill(program, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

/**
 * `start(args, { timeoutMs, input, started, env, signal })` for the person's program with this name, and `where()`, its full path or
 * null. It is looked for each time: the folder of the open project, which is left out, can be another one.
 */
export function ownWriter(name, { workbench, env, project }, startProgram = runProgram) {
  const asking = (run) => ownProgram(name, { describe: async (about) => ({ ...await workbench.describe(about), run }), env, project: project.folder() });
  return Object.freeze({
    async start(args, { timeoutMs, env: more = {}, ...given }) {
      const go = await asking((file, all, options) => startProgram(file, all, { ...options, ...given, env: { ...options.env, ...more } }));
      return go ? go(args, { timeoutMs }) : NOT_STARTED('ENOENT');
    },
    async where() { return (await asking((file) => file))?.([], {}) ?? null; },
  });
}
