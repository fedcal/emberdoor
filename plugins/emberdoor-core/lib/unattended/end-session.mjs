/**
 * How the launcher ends a session (ROADMAP M136). What the session started itself is ended by supervise-run.mjs, not here.
 *
 * Nothing is sent to a session that has ended: the system may have given its number to another program.
 *
 * Windows has no signal that asks a program to end, and `claude` may be a `.cmd` file, whose child is cmd.exe: ending
 * that one alone leaves the session running with nobody above it. So there the whole tree is ended at once, by
 * taskkill, which is started by its full path: PATH and the current folder do not choose the program.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { envValue } from '../../scripts/win-spawn.mjs';

/** How long a session has to end when it is asked to. Shorter than the 10 seconds of supervise-run.mjs, so that the account is still written. */
const END_MS = 5000;

/** `end()` ends the session, once; `over()` says that it has ended. The options are for tests. */
export function sessionEnder(child, { platform = process.platform, env = process.env, run = spawnSync, later = (then) => setTimeout(then, END_MS), cancel = clearTimeout } = {}) {
  let asked = false;
  let timer;
  const gone = () => child.exitCode !== null || child.signalCode !== null;
  const endTree = () => {
    const tool = path.win32.join(envValue(env, 'SystemRoot') || 'C:\\Windows', 'System32', 'taskkill.exe');
    if (run(tool, ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).status !== 0) child.kill('SIGKILL');
  };
  const end = () => {
    if (asked || gone()) return;
    asked = true;
    if (platform === 'win32') { endTree(); return; }
    child.kill('SIGTERM');
    timer = later(() => { if (!gone()) child.kill('SIGKILL'); });
  };
  return { end, over: () => cancel(timer) };
}
