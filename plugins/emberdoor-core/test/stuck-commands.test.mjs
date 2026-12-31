// scripts/stuck-commands.mjs: 0 none, 1 found, 2 could not measure, and it never stops anything.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { judge, parseTable, secondsOf } from '../../../scripts/stuck-commands.mjs';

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
    const quiet = (list, now) => look(list, { before: look(list).after, now });
    const list = [SHELL, [20, 10, 9000, 1, 'claude'], [21, 20, 9000, 1, 'node /x/mcp/server.mjs'], [22, 20, 9000, 0, 'bash scripts/heavy.sh npm test'], [23, 22, 1, 0, 'sleep 2'],
      [24, 20, 9000, 0, 'bash watch.sh'], [25, 24, 1, 0, 'sleep 60']];
    assert.deepEqual(why(quiet(list, 11_000)), []);
    assert.deepEqual(why(quiet(list, 14_000)), ['24 perhaps stuck: no processor used for 66 min']);
    const holder = [SHELL, [22, 10, 9000, 0, 'bash scripts/heavy.sh npm test'], [23, 22, 9000, 0, 'node --test a']];
    assert.deepEqual(why(quiet(holder, 11_000)), ['22 perhaps stuck: no processor used for 16 min'], 'one that holds a place does not wait in line');
    assert.deepEqual(why(look(holder, { before: look(holder).after, now: 11_000, ignore: /npm test/ })), []);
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
