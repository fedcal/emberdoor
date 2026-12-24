import { execFile } from 'node:child_process';

const MAX_OUTPUT = 1024 * 1024;

/** The system's own code first: a program stopped for printing too much is `killed` as well. */
const reasonOf = (error) => String(error.code ?? (error.killed ? 'timeout' : 'stopped'));

/**
 * Start one program with a fixed argument list. Never a shell, never a rejected promise: the caller
 * gets `{ code, stdout, stderr, reason }`, where `code` is null when the program did not finish.
 */
export function run(file, args, { cwd, env, timeoutMs }) {
  return new Promise((resolve) => {
    const started = () => execFile(file, args, { cwd, env, timeout: timeoutMs, maxBuffer: MAX_OUTPUT, windowsHide: true, shell: false, encoding: 'utf8' }, (error, stdout, stderr) => {
      if (!error) return resolve({ code: 0, stdout, stderr, reason: null });
      if (typeof error.code === 'number') return resolve({ code: error.code, stdout, stderr, reason: null });
      return resolve({ code: null, stdout, stderr, reason: reasonOf(error) });
    });
    // What Node.js refuses before it starts anything, it says at once and not to the function above.
    try { started(); } catch (error) { resolve({ code: null, stdout: '', stderr: '', reason: reasonOf(error) }); }
  });
}
