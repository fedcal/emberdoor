import { execFile, spawn } from 'node:child_process';
import { closeSync, fstatSync, openSync, readdirSync } from 'node:fs';

const MAX_OUTPUT = 1024 * 1024;
/** One that a program cannot refuse. What is stopped here only reads, so nothing is left half done. */
const END = 'SIGKILL';
const STOPPED = 'stopped';
const TIMEOUT = 'timeout';
const TOO_MUCH = 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';

/** The system's own code first: a program stopped for printing too much is `killed` as well. */
const reasonOf = (error) => String(error.code ?? (error.killed ? TIMEOUT : STOPPED));

const unanswered = (reason) => ({ code: null, stdout: '', stderr: '', reason });

/** The programs that may come to their end and are still going: for each, a promise kept when it has ended. */
const going = new Map();

const isOpen = (fd) => { try { fstatSync(fd); return true; } catch { return false; } };

/**
 * Starts a program that may outlive the app with nothing of what the app has open. On Linux it would get all of it, the
 * files of Chromium and its sockets, and hold it after the app has left; elsewhere the system keeps them back. Node.js
 * cannot close them there, so each has the empty device in its place. The numbers that are free are left alone: the
 * system may use one to say that the program could not be started.
 */
export function spawnAlone(file, args, options) {
  if (process.platform !== 'linux') return spawn(file, args, options);
  let empty = null;
  try {
    const { stdio } = options;
    let open = [];
    // Without the list, or a place for one more file, the program is worth more than what it would hold.
    try {
      empty = openSync('/dev/null', 'r+');
      open = readdirSync('/proc/self/fd').map(Number).filter((fd) => fd >= stdio.length && isOpen(fd));
    } catch { open = []; }
    const held = new Set(open);
    const places = Array.from({ length: Math.max(stdio.length, ...open.map((fd) => fd + 1)) }, (_, fd) => stdio[fd] ?? (held.has(fd) ? empty : 'ignore'));
    return spawn(file, args, { ...options, stdio: places });
  } finally { if (empty !== null) closeSync(empty); }
}

/** Starts it and never sends it a signal. `end` is called when it is no longer there; the answer is for who still waits. */
function startToEnd(file, args, { cwd, env }, { answer, end }) {
  let child;
  // A group of its own, so that Ctrl+C in the terminal the app was started from does not reach it. On Windows that would
  // take its console away, and with it the hidden one of what it starts: there it ends with the app. Not tried there.
  try {
    child = spawnAlone(file, args, { cwd, env, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, shell: false, detached: process.platform !== 'win32' });
  } catch (error) { end(); answer(unanswered(reasonOf(error))); return; }
  let kept = [];
  let size = 0;
  // Read to the last letter, wanted or not: a program stands still on a full pipe and can fail on a closed one.
  child.stdout.on('data', (part) => {
    size += part.length;
    if (size <= MAX_OUTPUT) { kept.push(part); return; }
    kept = [];
    answer(unanswered(TOO_MUCH));
  });
  child.on('error', (error) => { end(); answer(unanswered(reasonOf(error))); });
  child.on('exit', end);
  child.on('close', (code) => answer({ code, stdout: Buffer.concat(kept).toString('utf8'), stderr: '', reason: code === null ? STOPPED : null }));
}

/**
 * Like `run`, for a program that must not be cut off: Claude Code can be renewing its sign-in during any short command.
 * When the time is over, `signal` is raised or too much is printed, only the waiting ends. The next start of the same
 * program waits, within its own time, until this one has ended. When the app closes nothing is sent and nothing is waited
 * for: the program goes on alone, and what it prints from then on has no reader.
 */
function runToEnd(file, args, { cwd, env, timeoutMs, signal }) {
  return new Promise((resolve) => {
    let waiting = true;
    const answer = (result) => {
      if (!waiting) return;
      waiting = false;
      clearTimeout(limit);
      signal?.removeEventListener('abort', leave);
      resolve(result);
    };
    const leave = () => answer(unanswered(STOPPED));
    const limit = setTimeout(() => answer(unanswered(TIMEOUT)), timeoutMs);
    signal?.addEventListener('abort', leave, { once: true });
    const begin = () => {
      if (!waiting) return;
      const before = going.get(file);
      if (before) { before.then(begin); return; }
      let ended;
      const mine = new Promise((done) => { ended = done; });
      going.set(file, mine);
      startToEnd(file, args, { cwd, env }, { answer, end: () => { if (going.get(file) === mine) going.delete(file); ended(); } });
    };
    begin();
  });
}

/**
 * Start one program with a fixed argument list. Never a shell, never a rejected promise: the caller
 * gets `{ code, stdout, stderr, reason }`, where `code` is null when the program did not finish.
 *
 * It is stopped when its time is over, or when `signal` is raised because nobody waits for it any more. The signal is not
 * given to `execFile`, which would only ask the program to end (Node.js 26: `killSignal` is for the time limit alone).
 *
 * With `toEnd` it is never stopped (`runToEnd`), and `stderr` is always empty.
 */
export function run(file, args, { cwd, env, timeoutMs, signal, toEnd = false }) {
  if (signal?.aborted) return Promise.resolve(unanswered(STOPPED));
  if (toEnd) return runToEnd(file, args, { cwd, env, timeoutMs, signal });
  return new Promise((resolve) => {
    let child;
    const answer = (error, stdout, stderr) => {
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) return resolve({ code: null, stdout, stderr, reason: STOPPED });
      if (!error) return resolve({ code: 0, stdout, stderr, reason: null });
      if (typeof error.code === 'number') return resolve({ code: error.code, stdout, stderr, reason: null });
      return resolve({ code: null, stdout, stderr, reason: reasonOf(error) });
    };
    /** Its output is closed too: another program that it started may hold it open. */
    function stop() {
      child.stdout?.destroy();
      child.stderr?.destroy();
      child.kill(END);
    }
    // What Node.js refuses before it starts anything, it says at once and not to the function above.
    try {
      child = execFile(file, args, { cwd, env, timeout: timeoutMs, killSignal: END, maxBuffer: MAX_OUTPUT, windowsHide: true, shell: false, encoding: 'utf8' }, answer);
      signal?.addEventListener('abort', stop, { once: true });
    } catch (error) { resolve(unanswered(reasonOf(error))); }
  });
}
