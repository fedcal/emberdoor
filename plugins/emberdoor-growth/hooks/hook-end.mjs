/**
 * How a hook ends: by setting the exit code and running out of work, never by `process.exit`.
 *
 * `process.exit` joins V8's background threads from inside a JavaScript call. A background compile
 * that is waiting for the main thread to collect garbage then waits for ever, and so does the join:
 * the hook has decided and the process does not end (nodejs/node#64274, #67596). The same program
 * ending by itself did not hang in any run. nodejs/node#54918 reports a rarer hang on that path too,
 * so this lowers the risk and does not remove it; the time limit in hooks.json stays the last word.
 *
 * `endHook` still never returns: it throws a marker that nothing else handles. A `catch` around a
 * call that can end the hook MUST pass it on (`if (isHookEnd(err)) throw err;`). The first ending
 * wins: after it, nothing writes a second decision or changes the exit code.
 *
 * `emberdoor-growth/hooks/hook-end.mjs` is a copy of this file, because a plugin imports nothing
 * from another; a test holds the two identical.
 */
import fs from 'node:fs';

const HOOK_END = Symbol('emberdoor.hook-end');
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
