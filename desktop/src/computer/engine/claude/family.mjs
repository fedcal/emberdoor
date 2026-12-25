/**
 * Which programs belong to one that this app started. A program that it starts can leave its group, and goes on when only
 * the group is ended, so they are looked for by who started them too. A number is used again by the system after a while:
 * one counts as the same program only when it began at the same moment.
 *
 * It asks `ps`, which every Linux and macOS has. Where it does not answer, nothing is known beyond the group.
 */
import { run } from '../../run.mjs';

const PS = '/bin/ps';
const BUDGET_MS = 400;
/** The number, who started it, its state, and the moment it began, which is the last and has spaces. */
const ASK = ['-A', '-o', 'pid=,ppid=,stat=,lstart='];
const LINE = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S.*?)\s*$/;
const IN_GROUPS = process.platform !== 'win32';

/** Every program of this computer that has not ended, or null when nobody could say. One that waits to be buried has. */
async function everybody() {
  if (!IN_GROUPS) return null;
  const { code, stdout } = await run(PS, ASK, { cwd: '/', env: { LC_ALL: 'C' }, timeoutMs: BUDGET_MS });
  if (code !== 0) return null;
  const rows = stdout.split('\n').map((line) => LINE.exec(line)).filter(Boolean);
  return rows.filter(([, , , state]) => !state.startsWith('Z')).map(([, pid, parent, , born]) => ({ pid: Number(pid), parent: Number(parent), born }));
}

/** When the program with this number began, as `ps` writes it, or null when that cannot be said. */
export async function bornOf(pid) {
  return (await everybody())?.find((one) => one.pid === pid)?.born ?? null;
}

/**
 * All that `pid` has started, and what those have started, without itself: `[{ pid, born }]`. `seen` are those that were found
 * before: one that lost who started it still counts with what it starts. `pid` is null when that program is gone.
 */
export async function startedBy(pid, seen = []) {
  const all = await everybody() ?? [];
  const there = seen.filter((one) => all.some((other) => other.pid === one.pid && other.born === one.born)).map((one) => one.pid);
  const found = new Map();
  for (let from = [pid, ...there]; from.length > 0;) {
    const next = all.filter((one) => from.includes(one.parent) && !found.has(one.pid) && one.pid !== pid);
    next.forEach((one) => found.set(one.pid, one));
    from = next.map((one) => one.pid);
  }
  return [...found.values()].map(({ pid: number, born }) => ({ pid: number, born }));
}

/** Those of `list` that are still there. When nobody can say, all of them may be. */
export async function stillThere(list) {
  if (list.length === 0) return [];
  const all = await everybody();
  return all === null ? list : list.filter(({ pid, born }) => all.some((one) => one.pid === pid && one.born === born));
}

/** Whether anything is left of the group that `pid` leads. One that this person may not touch is there too. */
export function isGroupThere(pid) {
  if (!IN_GROUPS) return false;
  try { process.kill(-pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

/** Ends a whole group. One that is gone already needs nothing. */
export function endGroup(pid) {
  try { process.kill(-pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH' && error.code !== 'EPERM') throw error; }
}

/** Ends each of `list`, just after it was seen that it is still the same program. */
export function endEach(list) {
  for (const { pid } of list) try { process.kill(pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH' && error.code !== 'EPERM') throw error; }
}
