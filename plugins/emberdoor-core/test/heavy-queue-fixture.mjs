/**
 * A queue of scripts/heavy.sh in a folder of its own, for the tests of the queue and of its limits.
 * HEAVY_TEST_BASH names another bash: macOS ships 3.2 as /bin/bash.
 */
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const BASH = process.env.HEAVY_TEST_BASH || 'bash';
export const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'heavy.sh');
export const skip = process.platform === 'win32' && 'heavy.sh is a bash script for macOS and Linux';

export const dirs = [];
export const children = [];
/** The pids that the programs of a test wrote down: a `sleep` does not say which test started it. */
export const written = (home) => {
  try { return fs.readFileSync(path.join(home, 'pids'), 'utf8').split('\n').filter(Boolean).map(Number); } catch { return []; }
};
/** Every process that names one of the folders of these tests, or is written down in one. */
const named = () => {
  const pids = new Set(dirs.flatMap(written));
  return spawnSync('ps', ['-axww', '-o', 'pid=,stat=,command='], { encoding: 'utf8', timeout: 20_000 }).stdout
    .split('\n').map((l) => /^\s*(\d+) (\S+)\s+(.*)$/.exec(l)).filter((m) => m && !m[2].startsWith('Z'))
    .filter((m) => pids.has(Number(m[1])) || dirs.some((d) => m[3].includes(d))).map((m) => `${m[1]} ${m[3]}`);
};
/** Nothing may be left alive after the tests: what is, is stopped and is a failure. */
after(async () => {
  for (const c of children) {
    if (c.exitCode === null && c.signalCode === null) try { process.kill(-c.pid, 'SIGKILL'); } catch { /* gone */ }
  }
  let alive = named();
  for (const end = Date.now() + 20_000; alive.length && Date.now() < end; alive = named()) await new Promise((r) => setTimeout(r, 200));
  for (const l of alive) try { process.kill(Number.parseInt(l, 10), 'SIGKILL'); } catch { /* gone */ }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  assert.deepEqual(alive, [], 'processes were left alive after the tests');
});

export function queue(extra = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-heavy-'));
  dirs.push(home);
  const env = { ...process.env, HEAVY_HOME: home, HEAVY_PLACES: '1', HEAVY_EXTRA: '0', HEAVY_POLL: '0.05', ...extra };
  for (const name of ['HEAVY_FIRST', 'HEAVY_LIMIT', 'HEAVY_WAIT', 'HEAVY_STDIN', 'HEAVY_KEEP']) if (!(name in extra)) delete env[name];
  const at = (...p) => path.join(home, ...p);
  const tickets = () => fs.readdirSync(at('heavy-line')).sort();

  // A command in the queue. It appends its name to "order" when it starts, then stays until released.
  const job = (name, more = {}) => {
    const sh = 'echo "$1" >>"$2/order"; i=0; while [ ! -f "$2/go-$1" ] && [ $i -lt 600 ]; do sleep 0.05; i=$((i+1)); done';
    const child = spawn(BASH, [SCRIPT, 'sh', '-c', sh, 'job', name, home], { env: { ...env, ...more }, stdio: 'ignore', detached: true });
    children.push(child);
    return { pid: child.pid, done: new Promise((r) => child.on('exit', r)) };
  };
  const order = () => (fs.existsSync(at('order')) ? fs.readFileSync(at('order'), 'utf8').split('\n').filter(Boolean) : []);
  const release = (name) => fs.writeFileSync(at(`go-${name}`), '');
  // To files, and with KILL: a pipe that a grandchild holds open would keep spawnSync waiting past its own
  // timeout, and a test that waits inside spawnSync is not ended by --test-timeout either.
  const run = (...args) => {
    const files = ['out', 'err'].map((name) => at(`run-${name}`));
    const fds = files.map((f) => fs.openSync(f, 'w'));
    const r = spawnSync(BASH, [SCRIPT, ...args], { env, stdio: ['ignore', ...fds], timeout: 30_000, killSignal: 'SIGKILL' });
    fds.forEach((fd) => fs.closeSync(fd));
    assert.equal(r.error, undefined, `heavy.sh did not end within 30 s: ${args.join(' ').slice(0, 200)}`);
    const [stdout, stderr] = files.map((f) => fs.readFileSync(f, 'utf8'));
    return { status: r.status, stdout, stderr };
  };
  const waits = (pid) => () => fs.existsSync(at('heavy-line')) && tickets().some((t) => t.endsWith(`-${pid}`));
  return { home, env, at, tickets, job, order, release, run, waits };
}

export async function until(what, ok) {
  for (let i = 0; i < 600; i++) {
    if (ok()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`not seen within 30 s: ${what}`);
}

export const deadPid = () => spawnSync('sh', ['-c', 'echo $$'], { encoding: 'utf8' }).stdout.trim();
