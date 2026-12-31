/**
 * Which programs belong to one that this app started. A program that it starts can leave its group, and goes on when only
 * the group is ended, so they are looked for by who started them too. A number is used again by the system after a while:
 * one counts as the same program only when it began at the same moment.
 *
 * One whose helper was gone before anybody looked has lost that too. What it still has is the order of its run, which is in
 * its environment (options.mjs): that names the run and no other, so nothing of the person is ever taken for it.
 *
 * It asks `ps`, which every Linux and macOS has. Where it does not answer, nothing is known beyond the group.
 */
import { readFile } from 'node:fs/promises';
import { run } from '../../run.mjs';
import { ORDER_VARIABLE } from './options.mjs';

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

/** The number, the moment it began, and the command with its environment. macOS shows that of the person's programs, but not of those that come with it. */
const WITH_ENVIRONMENT = ['-E', '-ww', '-o', 'pid=,lstart=,command=', '-p'];
const LONG_LINE = /^\s*(\d+)\s+(\S+ +\S+ +\d+ +[\d:]+ +\d{4})\s(.*)$/;
/** What `run` reads of one program has an end, and an environment can be long. */
const AT_ONCE = 100;
/** The system writes the moment without the parts of a second. */
const ABOUT_MS = 2_000;

async function environmentsOfMac(pids) {
  const { code, reason, stdout } = await run(PS, [...WITH_ENVIRONMENT, pids.join(',')], { cwd: '/', env: { LC_ALL: 'C' }, timeoutMs: BUDGET_MS });
  // 1 without a word: none of them is there any more.
  if (code !== 0) return reason === null && stdout === '' ? [] : null;
  return stdout.split('\n').map((line) => LONG_LINE.exec(line)).filter(Boolean).map(([, pid, born, text]) => ({ pid: Number(pid), born, text }));
}
/** https://man7.org/linux/man-pages/man5/proc_pid_environ.5.html: that of another person cannot be read, and is not ours. */
const environmentsOfLinux = (all) => Promise.all(all.map(async ({ pid, born }) => ({ pid, born, text: await readFile(`/proc/${pid}/environ`, 'utf8').catch(() => '') })));

async function environmentsOf(all) {
  if (process.platform === 'linux') return environmentsOfLinux(all);
  const parts = Array.from({ length: Math.ceil(all.length / AT_ONCE) }, (_, i) => all.slice(i * AT_ONCE, (i + 1) * AT_ONCE).map(({ pid }) => pid));
  const read = await Promise.all(parts.map(environmentsOfMac));
  return read.includes(null) ? null : read.flat();
}
const isId = (runId) => typeof runId === 'string' && /^[\w-]+$/.test(runId);

/** The programs that have the order of this run: `[{ pid, born }]`, or null when nobody could say. Only what began after `since` is looked at. */
export async function carrying(runId, since = 0) {
  const all = isId(runId) ? await everybody() : null;
  if (all === null) return null;
  const read = await environmentsOf(all.filter(({ pid, born }) => pid !== process.pid && !(Date.parse(born) < since - ABOUT_MS)));
  const order = new RegExp(`(?:^|[\\s\\0])${ORDER_VARIABLE}=\\{[^\\0]*?"run":"${runId}"`);
  return read?.filter(({ text }) => order.test(text)).map(({ pid, born }) => ({ pid, born })) ?? null;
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
