// scripts/heavy.sh, the queue for heavy commands (runbook: run-shell-commands).
// Every test has its own queue folder, and waits for files rather than for time.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'heavy.sh');
const skip = process.platform === 'win32' && 'heavy.sh is a bash script for macOS and Linux';

const dirs = [];
const children = [];
after(() => {
  for (const c of children) {
    if (c.exitCode === null && c.signalCode === null) try { process.kill(-c.pid, 'SIGKILL'); } catch { /* gone */ }
  }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

function queue(extra = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-heavy-'));
  dirs.push(home);
  const env = { ...process.env, HEAVY_HOME: home, HEAVY_PLACES: '1', HEAVY_EXTRA: '0', HEAVY_POLL: '0.05', ...extra };
  delete env.HEAVY_FIRST;
  const at = (...p) => path.join(home, ...p);
  const tickets = () => fs.readdirSync(at('heavy-line')).sort();

  // A command in the queue. It appends its name to "order" when it starts, then stays until released.
  const job = (name, more = {}) => {
    const sh = 'echo "$1" >>"$2/order"; i=0; while [ ! -f "$2/go-$1" ] && [ $i -lt 600 ]; do sleep 0.05; i=$((i+1)); done';
    const child = spawn('bash', [SCRIPT, 'sh', '-c', sh, 'job', name, home], { env: { ...env, ...more }, stdio: 'ignore', detached: true });
    children.push(child);
    return { pid: child.pid, done: new Promise((r) => child.on('exit', r)) };
  };
  const order = () => (fs.existsSync(at('order')) ? fs.readFileSync(at('order'), 'utf8').split('\n').filter(Boolean) : []);
  const release = (name) => fs.writeFileSync(at(`go-${name}`), '');
  const run = (...args) => spawnSync('bash', [SCRIPT, ...args], { env, encoding: 'utf8', timeout: 30000 });
  const waits = (pid) => () => fs.existsSync(at('heavy-line')) && tickets().some((t) => t.endsWith(`-${pid}`));
  return { home, env, at, tickets, job, order, release, run, waits };
}

async function until(what, ok) {
  for (let i = 0; i < 600; i++) {
    if (ok()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`not seen within 30 s: ${what}`);
}

const deadPid = () => spawnSync('sh', ['-c', 'echo $$'], { encoding: 'utf8' }).stdout.trim();

async function arrivalOrder(t, lastIsFirst) {
  const q = queue(t);
  const a = q.job('a');
  await until('a runs', () => q.order().length === 1);
  const b = q.job('b');
  await until('b waits', q.waits(b.pid));
  const c = q.job('c', lastIsFirst ? { HEAVY_FIRST: '1' } : {});
  await until('c waits', q.waits(c.pid));
  for (const name of ['a', 'b', 'c']) q.release(name);
  await Promise.all([a.done, b.done, c.done]);
  return q.order();
}

describe('scripts/heavy.sh', { skip }, () => {
  test('waiters run in order of arrival', async () => {
    assert.deepEqual(await arrivalOrder({}, false), ['a', 'b', 'c']);
  });

  test('HEAVY_FIRST goes to the head of the line', async () => {
    assert.deepEqual(await arrivalOrder({}, true), ['a', 'c', 'b']);
  });

  test('order of arrival holds without perl', async () => {
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-heavy-bin-'));
    dirs.push(bin);
    for (const tool of ['bash', 'sh', 'mkdir', 'rmdir', 'rm', 'cat', 'ps', 'find', 'sleep', 'date', 'id', 'cksum', 'cut', 'tr', 'head', 'awk', 'sysctl', 'getconf', 'git']) {
      const real = spawnSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim();
      if (real.startsWith('/')) fs.symlinkSync(real, path.join(bin, tool));
    }
    assert.deepEqual(await arrivalOrder({ PATH: bin }, false), ['a', 'b', 'c']);
  });

  test('the exit code of the command is kept and the place is freed', () => {
    const q = queue();
    assert.equal(q.run('sh', '-c', 'exit 7').status, 7);
    assert.equal(q.run('true').status, 0);
    assert.deepEqual(fs.readdirSync(q.at('heavy-places')), []);
    assert.deepEqual(q.tickets(), []);
    assert.equal(q.run().status, 64);
  });

  test('the place of a dead holder is taken', () => {
    const q = queue();
    fs.mkdirSync(q.at('heavy-places', '1'), { recursive: true });
    fs.writeFileSync(q.at('heavy-places', '1', 'pid'), deadPid());
    assert.match(q.run('--status').stdout, /place 1: .*dead/);
    assert.equal(q.run('true').status, 0);
  });

  test('a place left without an owner for over a minute is taken', () => {
    const q = queue();
    fs.mkdirSync(q.at('heavy-places', '1'), { recursive: true });
    const old = new Date(Date.now() - 5 * 60_000);
    fs.utimesSync(q.at('heavy-places', '1'), old, old);
    assert.equal(q.run('true').status, 0);
  });

  test('the ticket of a dead waiter does not block the line', () => {
    const q = queue();
    fs.mkdirSync(q.at('heavy-line'), { recursive: true });
    fs.writeFileSync(q.at('heavy-line', `1-0000000000.0000-${deadPid()}`), 'gone\n');
    assert.equal(q.run('true').status, 0);
    assert.deepEqual(q.tickets(), []);
  });

  test('a waiter whose ticket was removed writes it again', async () => {
    const q = queue();
    const a = q.job('a');
    await until('a runs', () => q.order().length === 1);
    const b = q.job('b');
    await until('b waits', q.waits(b.pid));
    for (const t of q.tickets()) fs.rmSync(q.at('heavy-line', t));
    await until('b is back in line', q.waits(b.pid));
    assert.match(q.run('--status').stdout, new RegExp(`waiting: pid ${b.pid} `));
    q.release('a');
    q.release('b');
    await Promise.all([a.done, b.done]);
    assert.deepEqual(q.order(), ['a', 'b']);
  });

  test('the third place is used only while the load is low', async () => {
    const q = queue({ HEAVY_PLACES: '2', HEAVY_EXTRA: '1', HEAVY_LOAD: '10' });
    const loadFile = q.at('loadavg');
    fs.writeFileSync(loadFile, '99.50 1.00 1.00\n');
    q.env.HEAVY_LOADAVG_FILE = loadFile;
    const a = q.job('a');
    const b = q.job('b');
    await until('two run', () => q.order().length === 2);
    const c = q.job('c');
    await until('c waits', q.waits(c.pid));
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(q.order().length, 2, 'the third place was given under high load');
    fs.writeFileSync(loadFile, '0,40 1,00 1,00\n');
    await until('c runs', () => q.order().length === 3);
    for (const name of ['a', 'b', 'c']) q.release(name);
    await Promise.all([a.done, b.done, c.done]);
  });

  test('without HEAVY_HOME, every worktree of a repository shares one queue', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-heavy-repo-'));
    dirs.push(root);
    const env = { ...process.env, TMPDIR: root };
    delete env.HEAVY_HOME;
    const repo = path.join(root, 'repo');
    const git = (...args) => spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8' });
    fs.mkdirSync(repo);
    git('init', '-q');
    git('commit', '-q', '--allow-empty', '-m', 'x');
    assert.equal(git('worktree', 'add', '-q', path.join(root, 'other')).status, 0);
    const where = (cwd) => spawnSync('bash', [SCRIPT, '--status'], { cwd, env, encoding: 'utf8' }).stdout.split(' (load')[0];
    assert.equal(where(repo), where(path.join(root, 'other')));
    assert.ok(where(repo).startsWith(`queue: ${root}/heavy-`), where(repo));
  });
});
