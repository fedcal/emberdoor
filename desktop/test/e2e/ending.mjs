/**
 * How the page of an app under test ends, for the report of a test: what its process did, and when the app heard of it.
 * A computer where that takes long says why here: a crashed process stays until its memory has been read.
 */
import { readFile } from 'node:fs/promises';
import { setTimeout as after } from 'node:timers/promises';

const LOOK_MS = 10_000;
const EVERY_MS = 50;
/** For the news to come after the process has gone. It never does for a window that was closed. */
const AFTER_MS = 1_000;
const read = (file) => readFile(file, 'utf8').then((text) => text.trim(), () => null);
const lineOf = (text, name) => text?.split('\n').find((line) => line.startsWith(name))?.replace(/\s+/g, ' ') ?? `${name}: not said`;

async function stateOf(pid) {
  if (process.platform === 'linux') {
    const status = await read(`/proc/${pid}/status`);
    return status === null ? 'gone' : `${lineOf(status, 'State')}, ${lineOf(status, 'CoreDumping')}`;
  }
  try { process.kill(pid, 0); return 'there'; } catch { return 'gone'; }
}

/** What Linux does with a process that crashes. */
async function settings(pid) {
  if (process.platform !== 'linux') return [];
  const kernel = await Promise.all(['kernel/core_pattern', 'kernel/core_pipe_limit', 'fs/suid_dumpable'].map(async (name) => `${name}: ${await read(`/proc/sys/${name}`)}`));
  return [...kernel, `of the page: ${lineOf(await read(`/proc/${pid}/limits`), 'Max core file size')}`];
}

/** Call it before the page is made to end. The function it returns gives the report, at most `within` after this. */
export async function followEnding(app, within = LOOK_MS) {
  const pid = await app.evaluate((electron) => {
    globalThis.ended = null;
    electron.app.once('render-process-gone', (_event, _contents, { reason, exitCode }) => { globalThis.ended = { at: Date.now(), reason, exitCode }; });
    return electron.BrowserWindow.getAllWindows()[0].webContents.getOSProcessId();
  });
  const said = await settings(pid);
  const from = Date.now();
  const follow = async () => {
    let [last, changed, ended] = [null, 0, null];
    const isOver = () => last === 'gone' && (ended || Date.now() - changed > AFTER_MS);
    while (!isOver() && Date.now() - from < within) {
      const state = await stateOf(pid);
      if (state !== last) {
        [last, changed] = [state, Date.now()];
        said.push(`${changed - from} ms, its process: ${state}`);
      }
      ended ??= await app.evaluate(() => globalThis.ended).catch(() => null);
      await after(EVERY_MS);
    }
    return [...said, ended ? `${ended.at - from} ms, the app heard: ${ended.reason}, ${ended.exitCode}` : 'the app did not hear of it'].join('\n');
  };
  const report = follow();
  return () => report;
}
