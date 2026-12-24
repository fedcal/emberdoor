/**
 * Makes sure that the app hears of a page that has ended. Chromium says it (`render-process-gone`) only when the
 * system has taken the page's process away, and that can be minutes later:
 *
 * - On Linux a process that crashes stays, with all it had open, until the program that `core_pattern` names has read
 *   its memory. The system says so in one line of the process's status, which is looked at four times a second.
 * - A page that is frozen has not ended at all. It is asked for a sign of life; the limit is wider than the 30 seconds
 *   after which Chromium calls a page hung. Questions are counted, not seconds: a computer that was asleep is no silence.
 *
 * What it finds it stops, in the one way that needs no answer from the page. So the event comes, once, and whoever
 * listens to it needs no other case.
 */
import { readFileSync } from 'node:fs';

export const DYING_MS = 250;
export const ASK_MS = 10_000;
export const UNANSWERED = 3;
/** The system lets a process end at this signal also while its memory is being read. */
const END = 'SIGKILL';

/** Whether Linux is writing down the memory of a process that has crashed. False when it does not say. */
export function isDying(pid, read = readFileSync) {
  try { return /^CoreDumping:\s*1$/m.test(read(`/proc/${pid}/status`, 'utf8')); } catch { return false; }
}

/** `contents` is the page of a window; it is watched until the window closes. */
export function watchPage(contents, { platform = process.platform, dying = isDying, kill = process.kill, log = console.error } = {}) {
  let unanswered = 0;
  const stop = (why) => {
    const pid = contents.getOSProcessId();
    // Zero is a page with no process; as a number for `kill` it would mean the app itself.
    if (!(pid > 0)) return;
    log(`page: ${why}`);
    try { kill(pid, END); } catch (error) { log(`page: not stopped: ${error.code ?? error.name}`); }
  };
  const look = () => { if (dying(contents.getOSProcessId())) stop('crashed, and the system still holds it'); };
  const answered = () => { unanswered = 0; };
  const ask = () => {
    // Whoever stops the page in the developer tools wants it to stay so.
    if (contents.isDevToolsOpened()) return answered();
    if (unanswered >= UNANSWERED) { answered(); return stop('frozen'); }
    unanswered += 1;
    contents.executeJavaScript('0').then(answered, () => {});
    return undefined;
  };
  const timers = [setInterval(ask, ASK_MS), ...(platform === 'linux' ? [setInterval(look, DYING_MS)] : [])];
  contents.on('render-process-gone', answered);
  contents.once('destroyed', () => timers.forEach(clearInterval));
}
