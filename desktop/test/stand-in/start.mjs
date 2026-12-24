import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startClaudeSession } from '../../src/computer/agents/claude-session.mjs';

export const STAND_IN = fileURLToPath(new URL('./claude.mjs', import.meta.url));
export const SESSION = '11111111-1111-4111-8111-111111111111';
export const temporaryFolder = (t) => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'foundry-agents-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  return folder;
};

const SOON_MS = 10_000;
/** The promise, or a failure that says what was awaited: a test must not hang. */
export function soon(promise, what) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`still waiting for ${what}`)), SOON_MS); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
/** Looks again and again, for what a program writes and does not announce. */
export async function untilTrue(fits) {
  const end = Date.now() + SOON_MS;
  while (!fits()) {
    if (Date.now() > end) throw new Error(`still waiting for ${fits}`);
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
}

/** Timers that a test moves by hand, so none has to wait. */
export function handClock() {
  let timers = [];
  return {
    after(ms, action) { const timer = { ms, action }; timers = [...timers, timer]; return () => { timers = timers.filter((t) => t !== timer); }; },
    pass() { const due = timers; timers = []; for (const { action } of due) action(); return due.map((t) => t.ms); },
    get waiting() { return timers.length; },
  };
}

/** `spawn` that starts the stand-in instead of the program it is asked for, playing `plays`. */
export const spawnStandIn = (plays, log, seen = () => {}) => (program, args, options) => {
  seen({ program, args, options });
  return spawn(process.execPath, [STAND_IN, ...args], { ...options, env: { ...options.env, STAND_IN: plays, STAND_IN_LOG: log } });
};

/** A session with the stand-in, everything it said, and what the stand-in was given. */
export function play(t, plays, options = {}) {
  const folder = temporaryFolder(t);
  const log = path.join(folder, 'log');
  const news = [];
  const clock = handClock();
  let look = () => {};
  let made = 0;
  const session = startClaudeSession({
    program: '/usr/local/bin/claude', cwd: folder, env: { PATH: process.env.PATH }, spawn: spawnStandIn(plays, log), after: clock.after, id: SESSION,
    newId: () => `id-${made += 1}`, onNews: (one) => { news.push(one); look(); }, ...options,
  });
  t.after(() => { const over = session.end(); clock.pass(); clock.pass(); return over; });
  const until = (fits) => soon(new Promise((resolve) => {
    look = () => { const found = news.find(fits); if (found) resolve(found); };
    look();
  }), String(fits));
  const given = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
  return {
    session, news, clock, given, folder, until,
    said: (say) => until((n) => n.say === say),
    events: (name) => news.filter((n) => n.say === 'event' && (!name || n.event.event === name)).map((n) => n.event),
    answers: () => given().map((g) => g.given).filter((g) => g?.type === 'control_response').map((g) => g.response),
  };
}
