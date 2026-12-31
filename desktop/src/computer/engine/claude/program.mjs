/**
 * One program that this app has started, from its launch until nothing of it is left. `gone` is kept only then: when the
 * program itself has ended, and with it its group and every program that it was seen to have started. It is looked at each
 * second for that, because it can end by itself, and afterwards nobody can say who had started what.
 *
 * How it is ended (https://code.claude.com/docs/en/headless, "Stop a run with SIGTERM"):
 *   at once          SIGINT, which ends the turn, and its input is closed
 *   after 4 seconds  SIGTERM, on which it ends its running commands and leaves
 *   after 8 seconds  SIGKILL, for it and for all that it started
 * On Windows a signal ends a program at once (https://nodejs.org/api/child_process.html): its input is closed, and after 4
 * seconds `taskkill` ends it with what it started. Nobody has tried that on Windows yet.
 */
import path from 'node:path';
import { run, spawnAlone } from '../../run.mjs';
import { bornOf, carrying, endEach, endGroup, isGroupThere, startedBy, stillThere } from './family.mjs';
import { createLines } from './lines.mjs';

export const TIMES = Object.freeze({
  /** Between one way to end it and the next. */
  patienceMs: 4_000,
  /** How long after the last way it may still be there before this app says that it could not end it. */
  buriedMs: 800,
  /** What it wrote just before it ended is still read. */
  drainMs: 500,
  lookMs: 25,
  /** Between one look at what it has started and the next, while it runs. */
  everyMs: 1_000,
});
/** After so many looks without an answer the group and what was seen are all that is known. */
const MOST_SILENT = 10;
const WINDOWS = process.platform === 'win32';
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Windows has no group that a signal reaches. The program of the system is named by its full path. */
const endTree = (pid) => run(path.win32.join(process.env.SYSTEMROOT ?? 'C:\\Windows', 'System32', 'taskkill.exe'), ['/PID', String(pid), '/T', '/F'], { cwd: path.win32.parse(process.cwd()).root, env: {}, timeoutMs: 5_000 });

/**
 * What the program has started, as far as it was seen: it is looked at while it runs, until `ended` is kept. Those that left
 * its group are found by who started them, and at the end by the order of the run that they still have.
 */
function createFamily({ pid, ended, runId, times: { lookMs, everyMs } }) {
  const since = Date.now();
  let seen = [];
  function keep(now) {
    seen = [...seen.filter((one) => !now.some((other) => other.pid === one.pid && other.born === one.born)), ...now];
  }
  const add = async (from) => keep(await startedBy(from, seen));
  /** Whether it could be looked at. `ps` can be late on a computer that is busy, so one look without an answer is not the last. */
  let silent = 0;
  async function addCarrying() {
    const now = await carrying(runId, since);
    if (now === null) { silent += 1; return WINDOWS || silent > MOST_SILENT; }
    keep(now);
    return true;
  }
  async function watch() {
    let isOver = false;
    ended.then(() => { isOver = true; });
    while (!isOver) { await add(pid); await Promise.race([ended, pause(everyMs)]); }
  }
  const watching = watch();
  return {
    look: () => add(pid),
    /** Ends all that is left, and waits until it is. The program itself has ended. */
    async endLeft() {
      await watching;
      for (let wait = lookMs; ; wait = Math.min(2 * wait, 1_000)) {
        // Its own number says nothing any more: it can belong to another program by now.
        await add(null);
        const isLookedAt = await addCarrying();
        const left = await stillThere(seen);
        if (isLookedAt && left.length === 0 && !isGroupThere(pid)) return;
        if (isGroupThere(pid)) endGroup(pid);
        endEach(left);
        await pause(wait);
      }
    },
  };
}

/** Reads its output to the end, and says when it is closed. What it writes for people is read and forgotten: it can hold texts of the work. */
function listen(child, onLine) {
  const lines = createLines(onLine);
  child.stdout.on('data', lines.add);
  child.stderr.resume();
  return new Promise((resolve) => { child.stdout.once('close', () => { lines.finish(); resolve(); }); });
}

/**
 * Starts `program`, whose environment has the order of `runId`, and gives back what the run needs of it, or null when nothing was started.
 *   pid, born()      its number, and when it began as the system says it
 *   write(object)    one line on its input
 *   leave()          closes its input: it ends when it has nothing left to do
 *   end()            ends it as above. Kept when nothing is left; it fails when something still is
 *   gone             kept with `{ code }`, once, when nothing is left. `code` is null when a signal ended it
 *   hasEnded()       whether the program itself is gone: what it had started may take a moment longer
 *   silent           kept when its output is closed, also when it stays
 */
export function launch({ program, args, cwd, env, runId, onLine, times = TIMES, start = spawnAlone }) {
  let child;
  try { child = start(program, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], shell: false, windowsHide: true, detached: !WINDOWS }); } catch { return null; }
  child.on('error', () => {});
  // One that ends before it has read everything closes this side: how it ended says the rest.
  child.stdin.on('error', () => {});
  if (child.pid === undefined) return null;
  const { pid } = child;
  const silent = listen(child, onLine);
  let hasEnded = false;
  const ended = new Promise((resolve) => { child.once('exit', (code) => { hasEnded = true; resolve(code); }); });
  const family = createFamily({ pid, ended, runId, times });
  const gone = ended.then(async (code) => {
    await family.endLeft();
    await Promise.race([silent, pause(times.drainMs)]);
    for (const one of [child.stdin, child.stdout, child.stderr]) one.destroy();
    await silent;
    return Object.freeze({ code });
  });
  const inTime = (ms) => Promise.race([ended.then(() => true), pause(ms).then(() => hasEnded)]);

  async function askToLeave() {
    const from = performance.now();
    // Before anything is ended: afterwards nobody can say who had started what.
    await family.look();
    if (!WINDOWS) child.kill('SIGINT');
    child.stdin.end();
    if (await inTime(times.patienceMs)) return;
    if (WINDOWS) { await endTree(pid); return; }
    child.kill('SIGTERM');
    if (await inTime(2 * times.patienceMs - (performance.now() - from))) return;
    await family.look();
    endGroup(pid);
  }
  let ending = null;
  async function end() {
    ending ??= askToLeave();
    await ending;
    const isGone = await Promise.race([gone.then(() => true), pause(times.buriedMs).then(() => false)]);
    // The next one who asks tries again.
    if (!isGone) { ending = null; throw new Error('a program could not be ended'); }
  }
  return Object.freeze({
    pid, gone, silent, end,
    hasEnded: () => hasEnded,
    born: () => bornOf(pid),
    write: (object) => { if (!hasEnded && child.stdin.writable) child.stdin.write(`${JSON.stringify(object)}\n`); },
    async leave() { await family.look(); child.stdin.end(); },
  });
}
