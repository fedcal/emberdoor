// scripts/heavy.sh: what ends a command that never ends by itself, and what says that one is stuck.
// Every program a test starts writes its pid down, so that the test can prove that none is left.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { BASH, SCRIPT, skip, children, queue, until, written } from './heavy-queue-fixture.mjs';

const lives = (pid) => {
  try { process.kill(pid, 0); } catch { return false; }
  // A process that has ended and that nobody has asked about yet still answers to its number.
  return !/^\s*(Z|$)/.test(spawnSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' }).stdout);
};

/**
 * A command that never ends and does not listen to TERM, with a child, and a grandchild in a process
 * group of its own whose parent has already ended: the three that a simple kill leaves behind.
 */
const STUBBORN = `
trap '' TERM
echo $$ >>"$1/pids"
sleep 300 & echo $! >>"$1/pids"
node -e '
  const { spawn } = require("node:child_process");
  const c = spawn("sleep", ["301"], { detached: true, stdio: "ignore" });
  require("node:fs").appendFileSync(process.argv[1] + "/pids", c.pid + "\\n");
  c.unref();
  setTimeout(() => {}, 2500);
' "$1"
echo ready >"$1/ready"
while :; do sleep 0.2; done`;

const QUICK = { HEAVY_TICK: '1', HEAVY_GRACE: '1' };

function limits(extra = {}) {
  const q = queue({ ...QUICK, ...extra });
  const pids = () => written(q.home);
  const none = async () => {
    assert.ok(pids().length > 0, 'the command wrote no pid down');
    await until(`every process of the command has ended: ${pids()}`, () => pids().every((pid) => !lives(pid)));
  };
  const free = () => assert.deepEqual([fs.readdirSync(q.at('heavy-places')), q.tickets()], [[], []]);
  /** The queue in the background, with what it says. */
  const start = (args, more = {}, options = {}) => {
    const child = spawn(BASH, [SCRIPT, ...args], { env: { ...q.env, ...more }, stdio: ['ignore', 'ignore', 'pipe'], detached: true, ...options });
    children.push(child);
    const seen = { pid: child.pid, said: '', child };
    child.stderr?.on('data', (d) => { seen.said += d; });
    seen.done = new Promise((r) => child.on('close', (code, signal) => r(code ?? signal)));
    return seen;
  };
  return { ...q, pids, none, free, start };
}

describe('scripts/heavy.sh, the limits', { skip }, () => {
  test('at the limit the command and everything it started end, and the message says what to do', async () => {
    const q = limits({ HEAVY_LIMIT: '5' });
    const r = q.run('sh', '-c', STUBBORN, 'stubborn', q.home);
    assert.equal(r.status, 124, r.stderr);
    assert.match(r.stderr, /stopped after \d+ s.*limit of 5 s/);
    assert.match(r.stderr, /command: sh -c/);
    assert.match(r.stderr, /HEAVY_LIMIT=<seconds>/);
    assert.equal(q.pids().length, 3);
    await q.none();
    q.free();
  });

  test('a command that ends in time keeps its code, and leaves no watcher behind', () => {
    const q = limits({ HEAVY_LIMIT: '20' });
    const r = q.run('sh', '-c', 'echo out; exit 9');
    assert.deepEqual([r.status, r.stdout, r.stderr], [9, 'out\n', '[heavy] place 1\n']);
    const table = spawnSync('ps', ['-axww', '-o', 'command='], { encoding: 'utf8' }).stdout;
    assert.ok(table.length > 0);
    assert.deepEqual(fs.readdirSync(q.at('heavy-runs')), []);
    assert.equal(q.run('no-such-program-here').status, 127);
  });

  test('waiting in line is not running, and has its own limit', async () => {
    const q = limits({ HEAVY_LIMIT: '4' });
    const a = q.job('a', { HEAVY_LIMIT: '0' });
    await until('a runs', () => q.order().length === 1);
    const b = q.start(['sh', '-c', 'exit 3']);
    const c = q.start(['touch', q.at('ran')], { HEAVY_WAIT: '2' });
    assert.equal(await c.done, 75);
    assert.match(c.said, /waited .* never started.*HEAVY_WAIT=<seconds>/s);
    assert.ok(!fs.existsSync(q.at('ran')));
    assert.equal(q.tickets().length, 1, 'the one that gave up has left the line');
    await new Promise((r) => setTimeout(r, 3500));
    q.release('a');
    assert.equal(await a.done, 0, 'no limit at all with 0');
    assert.equal(await b.done, 3, 'five seconds in line are not five seconds of work');
  });

  test('a limit that is not a number is refused before waiting', () => {
    const q = limits();
    for (const name of ['HEAVY_LIMIT', 'HEAVY_WAIT']) {
      const r = spawnSync(BASH, [SCRIPT, 'true'], { env: { ...q.env, [name]: '10m' }, encoding: 'utf8', timeout: 20_000 });
      assert.equal(r.status, 64);
      assert.match(r.stderr, new RegExp(`${name} .*10m`));
    }
  });

  for (const [signal, code] of [['SIGTERM', 143], ['SIGINT', 130], ['SIGHUP', 129]]) {
    test(`${signal} ends the command too, not only the queue`, async () => {
      const q = limits();
      const a = q.start(['sh', '-c', STUBBORN, 'stubborn', q.home]);
      await until('the command runs', () => fs.existsSync(q.at('ready')));
      process.kill(a.pid, signal);
      assert.equal(await a.done, code);
      await q.none();
      q.free();
    });
  }

  test('when the shell that started it is gone, the command ends and a waiter leaves the line', async () => {
    const q = limits();
    const parent = (line) => {
      const p = spawn('sh', ['-c', `${line}; :`, 'parent', BASH, SCRIPT, q.home, STUBBORN], { env: q.env, stdio: 'ignore', detached: true });
      children.push(p);
      return p;
    };
    const one = parent('"$1" "$2" sh -c "$4" stubborn "$3"');
    await until('the command runs', () => fs.existsSync(q.at('ready')));
    const two = parent('"$1" "$2" touch "$3/ran"');
    await until('the other waits', () => q.tickets().length === 1);
    two.kill('SIGKILL');
    await until('the waiter has left', () => q.tickets().length === 0);
    one.kill('SIGKILL');
    await q.none();
    await until('the place is free', () => fs.readdirSync(q.at('heavy-places')).length === 0);
    assert.ok(!fs.existsSync(q.at('ran')));
  });

  test('HEAVY_KEEP lets a command outlive its shell', async () => {
    const q = limits({ HEAVY_KEEP: '1' });
    const p = spawn('sh', ['-c', '"$1" "$2" sh -c "sleep 4; echo done >\\"$3/kept\\"" & sleep 1', 'parent', BASH, SCRIPT, q.home], { env: q.env, stdio: 'ignore', detached: true });
    children.push(p);
    await until('it came to its end', () => fs.existsSync(q.at('kept')));
  });

  test('a queue killed by force does not leave its command behind', async () => {
    const q = limits();
    const a = q.start(['sh', '-c', STUBBORN, 'stubborn', q.home]);
    await until('the command runs', () => fs.existsSync(q.at('ready')));
    process.kill(a.pid, 'SIGKILL');
    await a.done;
    await q.none();
    await until('the place is free', () => fs.readdirSync(q.at('heavy-places')).length === 0);
  });

  // 2026-12-31: a worker of node --test waited inside spawnSync, where --test-timeout cannot reach it,
  // for a program that did not listen to TERM. Its runner was killed, and it stayed alive with parent 1.
  const BLOCKED = (home) => `import { test } from 'node:test'; import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
    test('blocked', () => {
      fs.appendFileSync(${JSON.stringify(`${home}/pids`)}, process.pid + '\\n');
      spawnSync('sh', ['-c', 'trap "" TERM; echo $$ >>"$1/pids"; echo ready >"$1/ready"; while :; do sleep 0.2; done', 'blocked', ${JSON.stringify(home)}], { timeout: 500 });
    });`;
  const suite = (q) => {
    const file = q.at('blocked.test.mjs');
    fs.writeFileSync(file, BLOCKED(q.home));
    return [process.execPath, '--test', '--test-timeout=1000', file];
  };
    test('a test worker that its own time limit cannot reach ends at the limit of the queue', async () => {
    const q = limits({ HEAVY_LIMIT: '6', NODE_TEST_CONTEXT: undefined });
    const r = q.run(...suite(q));
    assert.equal(r.status, 124, r.stderr);
    assert.equal(q.pids().length, 2);
    await q.none();
    q.free();
  });

  test('when a test runner is killed, its workers end with it', async () => {
    const q = limits({ NODE_TEST_CONTEXT: undefined });
    const a = q.start(suite(q));
    await until('the worker is blocked', () => fs.existsSync(q.at('ready')));
    const tree = q.at('heavy-runs', String(a.pid), 'tree');
    const worker = q.pids()[0];
    await until('the worker is known', () => fs.existsSync(tree) && fs.readFileSync(tree, 'utf8').includes(` ${worker}=`));
    const runner = Number(spawnSync('ps', ['-o', 'ppid=', '-p', String(worker)], { encoding: 'utf8' }).stdout);
    process.kill(runner, 'SIGKILL');
    assert.equal(await a.done, 137);
    assert.match(a.said, /was killed/);
    await q.none();
    q.free();
  });

  test('where the processes cannot be listed, the group of the command still ends at the limit', async () => {
    const q = limits({ HEAVY_LIMIT: '3' });
    fs.mkdirSync(q.at('bin'));
    fs.writeFileSync(q.at('bin', 'ps'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    q.env.PATH = `${q.at('bin')}:${q.env.PATH}`;
    const r = q.run('sh', '-c', 'trap "" TERM; echo $$ >>"$1/pids"; sleep 118 & echo $! >>"$1/pids"; while :; do sleep 0.2; done', 'group', q.home);
    assert.equal(r.status, 124, r.stderr);
    assert.equal(q.pids().length, 2);
    await q.none();
  });

  test('what a command leaves running when it ends well is named, not stopped', async () => {
    const q = limits();
    const r = q.run('sh', '-c', 'sleep 120 >/dev/null 2>&1 & echo $! >"$1/pids"', 'leaves', q.home);
    const [pid] = q.pids();
    assert.equal(r.status, 0);
    assert.match(r.stderr, new RegExp(`left these processes running: ${pid}\\b`));
    assert.ok(lives(pid));
    process.kill(pid, 'SIGKILL');
  });

  test('a process that has the number of another one is never touched', async () => {
    const stranger = spawn('sleep', ['120'], { stdio: 'ignore' });
    const q = limits({ HEAVY_TICK: '30' }); // one look, at the start: the list below stays as it is written here
    fs.writeFileSync(q.at('pids'), `${stranger.pid}\n`);
    const a = q.start(['sh', '-c', 'echo $$ >>"$1/pids"; echo ready >"$1/ready"; sleep 119; :', 'plain', q.home]);
    await until('the command runs', () => fs.existsSync(q.at('ready')));
    // The list of what the command started names the stranger's pid, with the start time of someone else.
    const list = q.at('heavy-runs', String(a.pid), 'tree');
    await until('the list is there', () => fs.existsSync(list));
    fs.writeFileSync(list, `${fs.readFileSync(list, 'utf8').trim()} ${stranger.pid}=another-start=0\n`);
    process.kill(a.pid, 'SIGTERM');
    assert.equal(await a.done, 143);
    assert.ok(lives(stranger.pid), 'the stranger was stopped');
    // And a place held under a number that now belongs to someone else is free.
    fs.mkdirSync(q.at('heavy-places', '1'), { recursive: true });
    fs.writeFileSync(q.at('heavy-places', '1', 'pid'), String(stranger.pid));
    fs.mkdirSync(q.at('heavy-runs', String(stranger.pid)), { recursive: true });
    fs.writeFileSync(q.at('heavy-runs', String(stranger.pid), 'born'), 'another-start\n');
    assert.equal(q.run('true').status, 0);
    assert.ok(lives(stranger.pid));
    stranger.kill('SIGKILL');
  });
});

describe('scripts/heavy.sh, the input of the command', { skip }, () => {
  const COUNT = ['sh', '-c', 'cat | wc -c | tr -d " "'];
  const with_ = (stdio, more = {}) => {
    const q = limits({ HEAVY_LIMIT: '15' });
    return new Promise((resolve) => {
      const child = spawn(BASH, [SCRIPT, ...COUNT], { env: { ...q.env, ...more }, stdio: [stdio, 'pipe', 'pipe'], detached: true });
      children.push(child);
      const r = { out: '', err: '' };
      child.stdout.on('data', (d) => { r.out += d; });
      child.stderr.on('data', (d) => { r.err += d; });
      child.on('close', (code) => resolve({ ...r, code, q }));
      if (more.HEAVY_STDIN) child.stdin.end('hello');
    });
  };

  test('an input left open is not passed on: the command does not wait for it, and it is said', async () => {
    const r = await with_('pipe');
    assert.deepEqual([r.code, r.out], [0, '0\n']);
    assert.match(r.err, /HEAVY_STDIN=1/);
  });

  test('HEAVY_STDIN=1 passes it, and a file is always passed', async () => {
    const piped = await with_('pipe', { HEAVY_STDIN: '1' });
    assert.deepEqual([piped.code, piped.out], [0, '5\n']);
    const fd = fs.openSync(SCRIPT, 'r');
    const file = await with_(fd);
    fs.closeSync(fd);
    assert.deepEqual([file.code, file.out], [0, `${fs.statSync(SCRIPT).size}\n`]);
    assert.doesNotMatch(file.err, /HEAVY_STDIN/);
  });
});

describe('scripts/heavy.sh --status', { skip }, () => {
  test('a command that uses no processor is perhaps stuck, and its processes are shown', async () => {
    const q = limits({ HEAVY_STUCK: '3' });
    const a = q.start(['sh', '-c', 'sleep 299; :']);
    await until('it is marked', () => /perhaps stuck/.test(q.run('--status').stdout));
    const { stdout } = q.run('--status');
    assert.match(stdout, new RegExp(`place 1: pid ${a.pid} .*perhaps stuck: no processor used for \\d+`));
    assert.match(stdout, /^ +\d+ .*sleep 299/m);
    await until('the one who started it reads it in the log', () => /perhaps stuck/.test(a.said));
    process.kill(a.pid, 'SIGTERM');
    await a.done;
  });

  test('a command that works is not', async () => {
    // The locale of the maintainer's Mac, where a decimal point is not one.
    const q = limits({ HEAVY_STUCK: '5', LC_ALL: 'it_IT.UTF-8' });
    const a = q.start([process.execPath, '-e', 'const end = Date.now() + 10000; while (Date.now() < end);']);
    await until('it has run for a while', () => Number((fs.existsSync(q.at('heavy-runs', String(a.pid), 'state')) ? fs.readFileSync(q.at('heavy-runs', String(a.pid), 'state'), 'utf8') : '0').split(' ')[0]) >= 7);
    const { stdout } = q.run('--status');
    assert.match(stdout, new RegExp(`place 1: pid ${a.pid} `));
    assert.doesNotMatch(stdout, /perhaps stuck/);
    assert.equal(await a.done, 0);
  });
});
