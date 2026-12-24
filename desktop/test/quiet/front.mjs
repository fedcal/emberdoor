/** Which process is in front on macOS, read many times while something else happens. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const EVERY_MS = 60;
const TOOL = '/usr/bin/lsappinfo';

/** The process in what `lsappinfo` says, or null. It is read as `pid = 7`, and as `"pid"=7`, which other versions may write. */
export function pidIn(about) {
  const number = /(?:"pid"|\bpid )\s*=\s*(\d+)/.exec(about)?.[1];
  return number ? Number(number) : null;
}

/** One look: the process, and what the tool said, for when no process can be read in it. */
async function look() {
  try {
    const front = (await run(TOOL, ['front'])).stdout.trim();
    const about = await run(TOOL, ['info', '-only', 'pid', front]);
    return { pid: pidIn(about.stdout), said: `front: ${front}; info: ${about.stdout} ${about.stderr}` };
  } catch (error) {
    return { pid: null, said: error.message };
  }
}

/**
 * `stop()` answers with how many times it looked, how many of those named no process, what was said the first of
 * those times, and every process that was in front at least once.
 */
export function watchFront() {
  const seen = [];
  let going = true;
  const looking = (async () => {
    while (going) {
      seen.push(await look());
      await new Promise((resolve) => { setTimeout(resolve, EVERY_MS); });
    }
  })();
  return {
    async stop() {
      going = false;
      await looking;
      const unread = seen.filter(({ pid }) => pid === null);
      const said = (unread[0]?.said ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
      return { looked: seen.length, unread: unread.length, said, front: [...new Set(seen.map(({ pid }) => pid))] };
    },
  };
}
