/**
 * How a hook ends: it sets the exit code and ends by itself, so that its answer is always written.
 * The time limit in hooks.json stays the last word.
 *
 * `endHook` still never returns: it throws a marker that nothing else handles. A `catch` around a
 * call that can end the hook MUST pass it on (`if (isHookEnd(err)) throw err;`). The first ending
 * wins: after it, nothing writes a second decision or changes the exit code.
 *
 * `emberdoor-growth/hooks/hook-end.mjs` is a copy of this file, because a plugin imports nothing
 * from another; a test holds the two identical.
 */
import fs from 'node:fs';

// A real Error, made once: when a thrown value is not an object, some Node versions print the source
// line of the throw to stderr themselves, and stderr must hold the hook's answer and nothing else.
const HOOK_END = new Error('emberdoor.hook-end');
let ended = false;

export const hookEnded = () => ended;
export const isHookEnd = (err) => err === HOOK_END;

/**
 * Record the ending without throwing, for a crash handler: a throw there would end the process
 * with Node's own status. Only the first call counts.
 */
export function settleHook(code) {
  if (ended) return;
  ended = true;
  process.exitCode = code;
  // Takes the marker, and anything that fails once the decision is made.
  process.on('uncaughtException', () => {});
  process.on('unhandledRejection', () => {});
}

/** End the hook with `code`. Nothing after the call runs. */
export function endHook(code = 0) {
  settleHook(code);
  throw HOOK_END;
}

/**
 * Write all of `text` to fd 1 or 2. `writeSync` can write part of a buffer, or none of it on a full
 * non-blocking pipe; what is left goes to the stream, which is flushed because the process ends by
 * itself.
 */
export function writeAll(fd, text) {
  if (ended) return;
  const buf = Buffer.from(text, 'utf8');
  let at = 0;
  try {
    while (at < buf.length) {
      const n = fs.writeSync(fd, buf, at, buf.length - at);
      if (n <= 0) break;
      at += n;
    }
  } catch { /* the stream takes the rest */ }
  if (at < buf.length) (fd === 2 ? process.stderr : process.stdout).write(buf.subarray(at));
}
