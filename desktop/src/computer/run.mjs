import { execFile } from 'node:child_process';

const MAX_OUTPUT = 1024 * 1024;
/** One that a program cannot refuse. What is started here only reads, so nothing is left half done. */
const END = 'SIGKILL';
const STOPPED = 'stopped';

/** The system's own code first: a program stopped for printing too much is `killed` as well. */
const reasonOf = (error) => String(error.code ?? (error.killed ? 'timeout' : STOPPED));

/**
 * Start one program with a fixed argument list. Never a shell, never a rejected promise: the caller
 * gets `{ code, stdout, stderr, reason }`, where `code` is null when the program did not finish.
 *
 * It is stopped when its time is over, or when `signal` is raised because nobody waits for it any more. The signal is not
 * given to `execFile`, which would only ask the program to end (Node.js 26: `killSignal` is for the time limit alone).
 */
export function run(file, args, { cwd, env, timeoutMs, signal }) {
  if (signal?.aborted) return Promise.resolve({ code: null, stdout: '', stderr: '', reason: STOPPED });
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
    } catch (error) { resolve({ code: null, stdout: '', stderr: '', reason: reasonOf(error) }); }
  });
}
