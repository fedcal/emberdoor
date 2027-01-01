// scripts/stuck-commands.mjs: 0 none, 1 found, 2 could not measure, and it never stops anything.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { judge, nameOf, parseTable, secondsOf } from '../../../scripts/stuck-commands.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'stuck-commands.mjs');
const skip = process.platform === 'win32' && 'it reads the processes of macOS and Linux';
const ROOT = '/work/repo';

/** Rows from [pid, parent, age, cpu, command]; each works in the repository unless `elsewhere` names it. */
function look(list, { before, now = 10_000, elsewhere = [], ...more } = {}) {
  const rows = new Map(list.map(([pid, parent, age, cpu, command]) => [pid, { pid, parent, age, cpu, born: `b${pid}`, command }]));
  const folders = new Map([...rows.keys()].map((pid) => [pid, elsewhere.includes(pid) ? '/home' : `${ROOT}/x`]));
  return judge({ rows, folders, roots: [ROOT], before, now, self: 999, ...more });
}
const why = ({ found }) => found.map((f) => `${f.row.pid} ${f.why}`);
const SHELL = [10, 5, 5000, 1, '-zsh'];

describe('what one look says', () => {
  test('durations of macOS and of Linux', () => {
    assert.deepEqual(['0:02.77', '01:02:03', '2-01:00:00', '1050:05.50'].map(secondsOf), [2.77, 3723, 176_400, 63_005.5]);
    assert.throws(() => secondsOf('soon'));
  });

  test('a table with a command that holds spaces, and without what has ended', () => {
    const rows = parseTable('  7  1 S    01:00   0:00.10 Thu Dec  3 16:37:01 2026 node --test a b\n  8  1 Z  01:00 0:00.00 Thu Dec 31 16:37:01 2026 (node)\n');
    assert.deepEqual([...rows.values()], [{ pid: 7, parent: 1, age: 60, cpu: 0.1, born: 'Thu_Dec_3_16:37:01_2026', command: 'node --test a b' }]);
  });

  test('an orphan is found at the first look, once it is a minute old', () => {
    assert.deepEqual(why(look([[20, 1, 90, 0, 'node --test a.test.mjs']])), ['20 orphan: its parent is gone']);
    assert.deepEqual(why(look([[20, 1, 30, 0, 'node --test a.test.mjs']])), []);
    assert.deepEqual(why(look([[1, 0, 9e5, 0, '/sbin/init'], [3, 1, 9e5, 0, '/usr/lib/systemd/systemd --user'], [20, 3, 90, 0, 'node --test a']], { elsewhere: [1, 3] })), ['20 orphan: its parent is gone']);
    assert.deepEqual(why(look([[20, 1, 90, 0, 'node --test a']], { elsewhere: [20] })), [], 'not of this repository');
  });

  test('idle is judged between two looks, over the whole tree', () => {
    const list = (cpu, age) => [SHELL, [20, 10, age, 0.1, 'node --test a'], [21, 20, age, cpu, 'node a.test.mjs']];
    const one = look(list(1, 700));
    assert.deepEqual([why(one), one.unjudged.map((u) => u.row.pid)], [[], [20]], 'old enough, and nothing to compare with');
    const two = look(list(1.2, 1010), { before: one.after, now: 10_310 });
    assert.deepEqual([why(two), two.unjudged], [['20 perhaps stuck: no processor used for 5 min'], []]);
    const busy = look(list(9, 1010), { before: one.after, now: 10_310 });
    assert.deepEqual([why(busy), busy.unjudged], [[], []], 'the child works');
    const other = look(list(1.2, 1010), { before: { '20 someone-else': one.after['20 b20'] }, now: 10_310 });
    assert.equal(other.unjudged.length, 1, 'the same number is not the same process');
  });

  test('a poll that costs a little processor is idle too', () => {
    const list = (cpu) => [SHELL, [20, 10, 900, cpu, 'node --test a']];
    let seen = look(list(1));
    for (let i = 1; i <= 11; i += 1) seen = look(list(1 + i * 0.15), { before: seen.after, now: 10_000 + i * 30 });
    assert.deepEqual(why(seen), ['20 perhaps stuck: no processor used for 5 min']);
  });

  test('what waits by trade or in line is left out, and a loop around sleep has an hour', () => {
    const quiet = (list, now) => { let r = look(list); for (let t = 10_600; t < now + 600; t += 600) r = look(list, { before: r.after, now: Math.min(t, now) }); return r; };
    const list = [SHELL, [20, 10, 9000, 1, 'claude'], [21, 20, 9000, 1, 'node /x/mcp/server.mjs'], [22, 20, 9000, 0, 'bash scripts/heavy.sh npm test'], [23, 22, 1, 0, 'sleep 2'],
      [24, 20, 9000, 0, 'bash watch.sh'], [25, 24, 1, 0, 'sleep 60']];
    assert.deepEqual(why(quiet(list, 11_000)), []);
    assert.deepEqual(why(quiet(list, 14_000)), ['24 perhaps stuck: no processor used for 66 min']);
    const holder = [SHELL, [22, 10, 9000, 0, 'bash scripts/heavy.sh npm test'], [23, 22, 9000, 0, 'node --test a']];
    assert.deepEqual(why(quiet(holder, 11_000)), ['22 perhaps stuck: no processor used for 16 min'], 'one that holds a place does not wait in line');
    assert.deepEqual(why(quiet([...holder, [24, 22, 9000, 0, 'bash scripts/heavy.sh npm test'], [25, 24, 1, 0, 'sleep 5']], 11_000)), ['22 perhaps stuck: no processor used for 16 min'], 'the watcher of the queue sleeps, not the command');
    const inShell = [SHELL, [19, 10, 9000, 0, 'sh -c scripts/heavy.sh npm test; echo'], ...[[22, 19, 9000, 0, 'bash scripts/heavy.sh npm test'], [24, 22, 9000, 0, 'bash scripts/heavy.sh npm test'], [25, 24, 1, 0, 'sleep 5']]];
    assert.deepEqual(why(quiet([...inShell, [23, 22, 9000, 0, 'node --test a']], 11_000)), ['19 perhaps stuck: no processor used for 16 min']);
    assert.deepEqual(why(quiet(inShell.slice(0, 3).concat([[26, 22, 1, 0, 'sleep 2']]), 11_000)), [], 'a shell whose command waits in line');
    assert.deepEqual(why(look(holder, { before: look(holder).after, now: 10_600, ignore: 'npm test' })), []);
    assert.equal(why(look(holder, { before: look(holder).after, now: 10_600, ignore: 'npm.test' })).length, 1, 'plain text, not a pattern');
  });

  test('children that come and go are work, except a sleep', () => {
    const list = (child) => [SHELL, [20, 10, 900, 0.1, 'sh build.sh'], [child, 20, 0, 0.1, 'cc -c a.c']];
    assert.deepEqual(why(look(list(31), { before: look(list(30)).after, now: 10_400 })), []);
    assert.deepEqual(why(look(list(30), { before: look(list(30)).after, now: 10_400 })), ['20 perhaps stuck: no processor used for 6 min']);
  });

  /** One look each minute; `child` gives the command that is there at each of them, always a new process. */
  const everyMinute = (minutes, child, sleep = false) => {
    let r;
    for (let i = 0; i <= minutes; i += 1) {
      const list = [SHELL, [20, 10, 900 + i * 60, 0, 'sh -c loop'], [100 + i, 20, 0, 0.02, child(i)], ...(sleep ? [[5000 + i, 20, 0, 0, 'sleep 5']] : [])];
      r = look(list, { before: r?.after, now: 10_000 + i * 60 });
    }
    return why(r);
  };
  test('a loop that only starts the same program again is said to repeat, after an hour, and not to be stuck', () => {
    for (const sleep of [false, true]) {
      assert.deepEqual(everyMinute(59, () => 'curl -s --token=S3 http://x', sleep), []);
      assert.deepEqual(everyMinute(61, () => 'curl -s --token=S3 http://x', sleep), ['20 perhaps only repeating: for 61 min it has started nothing new, only curl … again']);
    }
    assert.deepEqual(everyMinute(120, (i) => (i % 2 ? 'nc -z h 1' : 'curl http://x')), ['20 perhaps only repeating: for 119 min it has started nothing new, only curl …, nc … again']);
    assert.deepEqual(everyMinute(120, (i) => `cc -c f${i}.c`), [], 'a build starts something new each time');
  });
  test('what a loop repeats is not kept in the state file as it is written', () => {
    const list = [SHELL, [20, 10, 900, 0, 'sh -c loop'], [30, 20, 0, 0, 'curl --token=S3']];
    assert.doesNotMatch(JSON.stringify(look(list, { before: look(list).after, now: 10_060 }).after), /S3/);
  });

  test('a queued command that waits hides neither a hung one beside it nor the queue inside the queue', () => {
    const twice = (list) => why(look(list, { before: look(list).after, now: 10_400 }));
    const waiter = (parent) => [[40, parent, 900, 0, 'bash scripts/heavy.sh npm test'], [41, 40, 1, 0, 'sleep 2']];
    const script = [SHELL, [20, 10, 900, 0, 'sh both.sh'], ...waiter(20)];
    assert.deepEqual(twice(script), []);
    assert.deepEqual(twice([...script, [30, 20, 900, 0, 'node hung.mjs']]), ['20 perhaps stuck: no processor used for 6 min']);
    assert.deepEqual(twice([SHELL, [22, 10, 900, 0, 'bash scripts/heavy.sh sh inner.sh'], [23, 22, 900, 0, 'sh inner.sh'], ...waiter(23)]), ['22 perhaps stuck: no processor used for 6 min']);
  });

  test('a state file of another version is the same as none', () => {
    const list = [SHELL, [20, 10, 900, 0.1, 'node a.mjs']];
    for (const old of [{ since: 1, used: 0, cpu: {}, at: 9999 }, null, 'x']) assert.equal(look(list, { before: { '20 b20': old } }).unjudged.length, 1);
  });

  test('two looks too far apart are not compared: the computer may have been asleep in between', () => {
    const list = [SHELL, [20, 10, 900, 0.1, 'node a.mjs']];
    const seen = look(list, { before: look(list).after, now: 40_000 });
    assert.deepEqual([why(seen), seen.unjudged.length], [[], 1]);
  });

  test('only the program decides what waits by trade, not a word in its arguments', () => {
    const left = ['tmux', '/Applications/Docker.app/Contents/x serve', 'node /p/emberdoor-core/mcp/server.mjs', 'node /c/cli/mcp-server-wrapper.js', '/x/Python.app/Contents/MacOS/Python /b/analytics-mcp', 'git -C /r for-each-ref --format=x', '-zsh', 'node /n/typescript-language-server --stdio'];
    const kept = ['node --test plugins/x/test/mcp-server.test.mjs', 'docker run --rm x', 'open /Applications/X.app', 'node build.mjs --out mcp/server.mjs', 'cat claude', 'git push', 'bash -c x', '/x/Python.app/Contents/MacOS/Python a.py'];
    const judged = (command) => { const list = [SHELL, [20, 10, 900, 0, command]]; return why(look(list, { before: look(list).after, now: 10_400 })).length; };
    assert.deepEqual([left.filter(judged), kept.filter((c) => !judged(c))], [[], []]);
    const server = [SHELL, [20, 10, 900, 0, 'node /c/mcp-server-wrapper.js'], [21, 20, 900, 0, 'node /c/dist/run.js']];
    assert.deepEqual(why(look(server, { before: look(server).after, now: 10_400 })), [], 'nor what a server starts for itself');
  });

  test('a command is named by its program and script, never by its arguments', () => {
    const names = {
      'node --test plugins/a/test/b.test.mjs --token=S3': 'node --test b.test.mjs …',
      'curl -H Authorization: S3 https://u:S3@h': 'curl …',
      '/usr/bin/env API_KEY=S3 npm test': 'env …',
      'npm run build': 'npm run build',
      'npm publish --otp S3': 'npm publish …',
      'mysql S3': 'mysql …',
      'sh -c export KEY=S3; run': 'sh -c …',
      'bash scripts/heavy.sh git push https://S3@h': 'heavy.sh: git push …',
      'mysql -pS3.sh': 'mysql …',
      'echo heavy.sh S3': 'echo heavy.sh …',
      'sleep 30': 'sleep 30',
      eza: 'eza',
    };
    for (const [command, name] of Object.entries(names)) assert.equal(nameOf(command), name);
  });

  test('inside the shell of the assistant, the command is what is named', () => {
    const list = [SHELL, [20, 10, 900, 0, '/bin/zsh -c source /h/shell-snapshots/s.sh && ls'], [21, 20, 900, 0, 'eza']];
    assert.deepEqual(look(list).unjudged.map((u) => u.row.pid), [21]);
  });
});

describe('the command', { skip }, () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-stuck-')));
  const started = [];
  after(() => {
    for (const p of started) try { process.kill(p, 'SIGKILL'); } catch { /* gone */ }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(repo);
  spawnSync('git', ['init', '-q', repo]);
  const run = (args = [], options = {}) => {
    const r = spawnSync(process.execPath, [SCRIPT, '--state', path.join(dir, 'state.json'), ...args], { cwd: repo, encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL', ...options });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };

  test('0 with nothing, 1 with a command that waits for its input, which goes on', async () => {
    const none = run();
    assert.equal(none.code, 0, none.out + none.err);
    assert.match(none.out, /0 commands of this repository looked at/);
    const cat = spawn('cat', [], { cwd: repo, stdio: ['pipe', 'ignore', 'ignore'] });
    started.push(cat.pid);
    const minutes = ['--minutes', '0.03'];
    let r = run(minutes);
    for (const end = Date.now() + 30_000; r.code !== 1 && Date.now() < end; r = run(minutes)) await new Promise((go) => setTimeout(go, 500));
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, new RegExp(`perhaps stuck: .*pid ${cat.pid}, .*cat`));
    assert.equal(cat.exitCode, null);
    process.kill(cat.pid, 0);
    cat.kill('SIGKILL');
  });

  test('a command that is stuck in the queue is found, by name and without its arguments', async () => {
    const heavy = path.resolve(path.dirname(SCRIPT), 'heavy.sh');
    const env = { ...process.env, HEAVY_HOME: path.join(dir, 'queue'), HEAVY_TICK: '1', HEAVY_GRACE: '1', HEAVY_LIMIT: '100' };
    const q = spawn('bash', [heavy, process.execPath, '-e', 'setInterval(() => {}, 1e6)', '--', '--token=FAKE-SECRET'], { cwd: repo, env, stdio: 'ignore' });
    const ended = new Promise((r) => { q.on('exit', r); });
    started.push(q.pid);
    let r = run(['--minutes', '0.05']);
    for (const end = Date.now() + 40_000; r.code !== 1 && Date.now() < end; r = run(['--minutes', '0.05'])) await new Promise((go) => { setTimeout(go, 1000); });
    q.kill('SIGTERM');
    assert.equal(await ended, 143);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, new RegExp(`perhaps stuck: .*pid ${q.pid}, .*heavy\\.sh: node -e …`));
    assert.doesNotMatch(r.out, /FAKE-SECRET/);
  });

  test('2 when it could not measure: no repository, no list of processes, a wrong option', () => {
    assert.equal(run([], { cwd: dir }).code, 2);
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'ps'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const blind = run([], { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
    assert.deepEqual([blind.code, /could not be listed/.test(blind.err)], [2, true], blind.err);
    assert.equal(run(['--minutes', 'soon']).code, 2);
    assert.equal(run(['--kill', 'all']).code, 2);
  });
});
