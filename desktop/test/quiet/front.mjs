/** Which process is in front on macOS, read many times while something else happens. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const EVERY_MS = 60;
const TOOL = '/usr/bin/lsappinfo';

async function frontProcess() {
  const { stdout: name } = await run(TOOL, ['front']);
  const { stdout: about } = await run(TOOL, ['info', '-only', 'pid', name.trim()]);
  return Number(/pid = (\d+)/.exec(about)?.[1] ?? NaN);
}

/** `stop()` answers with how many times it looked and every process that was in front at least once. */
export function watchFront() {
  const seen = [];
  let going = true;
  const looking = (async () => {
    while (going) {
      seen.push(await frontProcess().catch(() => NaN));
      await new Promise((resolve) => { setTimeout(resolve, EVERY_MS); });
    }
  })();
  return { async stop() { going = false; await looking; return { looked: seen.length, unread: seen.filter(Number.isNaN).length, front: [...new Set(seen)] }; } };
}
