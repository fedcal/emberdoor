/**
 * The person's own state folder: the recorded answers, and the empty folders that programs are started in. Such a
 * folder can hold a transcript or a document, so it goes away at the end, on an interruption, and, when the process was
 * killed and could do nothing, at the next start.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function personalState({ home = os.homedir() } = {}) {
  return path.join(home, ...(process.platform === 'win32' ? ['AppData', 'Local'] : ['.local', 'state']), 'emberdoor');
}

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const PATIENCE_MS = 5000;
/** Longer than any program may run (lib/outward/programs.mjs): by then the number in the name belongs to another process. */
const OLD_MS = 24 * 60 * 60 * 1000;

const folders = new Set();
const children = new Set();
let stopped = null;

const discard = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
function atExit() {
  children.forEach((c) => c.kill('SIGKILL'));
  folders.forEach(discard);
}

/** Passes the signal on to the program, whose end then ends the command. With no program, or a second signal, it ends here. */
function interrupt(signal) {
  const leave = () => process.exit(128 + os.constants.signals[signal]);
  if (stopped || !children.size) leave();
  stopped = signal;
  children.forEach((c) => c.kill(signal));
  setTimeout(leave, PATIENCE_MS).unref();
}

/** While `child` runs, an interruption of this process ends it too. */
export function follow(child) {
  children.add(child);
  child.once('exit', () => children.delete(child));
}
/** Did a signal end the work? A program can exit with 0 after one, with half of its text written. */
export const wasInterrupted = () => stopped !== null;

const runs = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } };
/** Removes what a killed process left: the name of a folder says which process made it. */
function sweep(base) {
  for (const name of fs.readdirSync(base)) {
    const pid = Number(/^graph-(\d+)-/.exec(name)?.[1]);
    if (!pid) continue;
    const dir = path.join(base, name);
    try { if (!runs(pid) || Date.now() - fs.lstatSync(dir).mtimeMs > OLD_MS) discard(dir); } catch { /* another process removed it first */ }
  }
}

/**
 * Calls `use(folder)` with a new empty folder that only this person can open (mkdtemp makes it 0700), then removes it.
 * Not the shared temporary folder: a program that loads code from where it stands would load what others left there.
 */
export async function inPrivateFolder(seam, use) {
  const made = path.join(personalState(seam), 'run');
  fs.mkdirSync(made, { recursive: true, mode: 0o700 });
  const base = fs.realpathSync(made);
  sweep(base);
  if (!folders.size) { process.on('exit', atExit); SIGNALS.forEach((s) => process.on(s, interrupt)); }
  const dir = fs.mkdtempSync(path.join(base, `graph-${process.pid}-`));
  folders.add(dir);
  try { return await use(dir); } finally {
    discard(dir);
    folders.delete(dir);
    if (!folders.size) { process.off('exit', atExit); SIGNALS.forEach((s) => process.off(s, interrupt)); }
  }
}
