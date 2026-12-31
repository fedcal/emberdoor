#!/usr/bin/env node
/**
 * Stop a program nobody watches, with everything it started, when it goes silent (ROADMAP M136, REQ-ECCX-020).
 *
 *   node supervise-run.mjs --heartbeat <file> --seconds <n> [--grace <n>] -- <program> [arguments]
 *
 * The program runs in a process group of its own. When `<file>` was not written for `--seconds`, or when this script
 * gets INT, TERM or HUP, the whole group gets TERM, and KILL after `--grace` seconds (10 when not given).
 * Exit: the program's own code; 124 stopped because it went silent; 128 + the signal when a person stopped it;
 * 127 the program could not be started; 64 a wrong use.
 *
 * On Windows there is no process group: `taskkill /T /F` ends the tree at once, with no polite stop first.
 *
 * WHAT IT DOES NOT DO. A process that leaves the group on purpose (setsid, a container, a service) is not seen. A call
 * that is longer than `--seconds` writes no heartbeat while it runs: give more seconds than your longest one takes.
 * It does not judge what the program does; that is the gate of emberdoor-core. Node standard library only.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';

const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 };
const WINDOWS = process.platform === 'win32';

function options(argv) {
  const at = argv.indexOf('--');
  const own = argv.slice(0, at === -1 ? argv.length : at);
  const given = {};
  for (let i = 0; i < own.length; i += 2) {
    if (!['--heartbeat', '--seconds', '--grace'].includes(own[i]) || own[i + 1] === undefined) return null;
    given[own[i].slice(2)] = own[i + 1];
  }
  const [seconds, grace] = [Number(given.seconds), Number(given.grace ?? 10)];
  const command = at === -1 ? [] : argv.slice(at + 1);
  return given.heartbeat && seconds > 0 && grace >= 0 && Number.isFinite(seconds + grace) && command.length ? { heartbeat: given.heartbeat, seconds, grace, command } : null;
}

const alive = (pid) => { try { process.kill(-pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const signal = (pid, name) => { try { process.kill(-pid, name); } catch { /* the group is gone */ } };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** End the group: ask, wait for the grace period, then force. The group can outlive the program that led it. */
async function end(pid, grace) {
  if (WINDOWS) { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); return; }
  signal(pid, 'SIGTERM');
  for (const until = Date.now() + grace * 1000; Date.now() < until && alive(pid);) await wait(50);
  if (alive(pid)) signal(pid, 'SIGKILL');
}

async function main() {
  const o = options(process.argv.slice(2));
  if (!o) { console.error('usage: node supervise-run.mjs --heartbeat <file> --seconds <n> [--grace <n>] -- <program> [arguments]'); return 64; }
  const started = Date.now();
  const child = spawn(o.command[0], o.command.slice(1), { detached: !WINDOWS, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
  return new Promise((resolve) => {
    let stopping = false;
    const stop = async (code, why) => {
      if (stopping) return;
      stopping = true;
      clearInterval(look);
      console.error(`supervise-run: ${why}; stopping it and what it started`);
      await end(child.pid, o.grace);
      resolve(code);
    };
    // The start counts as the first sign of life; a file left by an earlier run is older than that.
    const last = () => { try { return Math.max(started, fs.statSync(o.heartbeat).mtimeMs); } catch { return started; } };
    const look = setInterval(() => {
      if (Date.now() - last() > o.seconds * 1000) stop(124, `no heartbeat for ${o.seconds} seconds`);
    }, Math.min(1000, (o.seconds * 1000) / 4));
    for (const [name, n] of Object.entries(SIGNALS)) process.on(name, () => stop(128 + n, `got ${name}`));
    child.on('error', (e) => { if (stopping) return; stopping = true; clearInterval(look); console.error(`supervise-run: ${o.command[0]} could not be started (${e.code})`); resolve(127); });
    child.on('exit', async (code, name) => {
      if (stopping) return;
      stopping = true;
      clearInterval(look);
      // What it left behind in its group has nobody to watch it any more.
      if (!WINDOWS && alive(child.pid)) await end(child.pid, o.grace);
      resolve(code ?? 128 + (SIGNALS[name] ?? 9));
    });
  });
}

process.exit(await main());
