/** The stop path of a run nobody watches (ROADMAP M136, REQ-ECCX-020), on a tree of real processes. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'supervise-run.mjs');
const GRACE = 1;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * A program, its child and its grandchild; all of them ignore TERM when `deaf`. The first one writes the heartbeat
 * `beats` times and then goes silent. Each writes its number down, and ends by itself after 30 seconds.
 */
function tree(t, { deaf = false, beats = 3, quits = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-supervise-'));
  const file = path.join(dir, 'tree.mjs');
  fs.writeFileSync(file, `import { spawn } from 'node:child_process'; import fs from 'node:fs';
const [level] = process.argv.slice(2).map(Number);
${deaf ? "process.on('SIGTERM', () => {});" : ''}
fs.writeFileSync(${JSON.stringify(dir)} + '/pid-' + level, String(process.pid));
if (level < 2) spawn(process.execPath, [${JSON.stringify(file)}, String(level + 1)], { stdio: 'ignore' });
let left = ${beats};
if (level === 0) setInterval(() => { if (left-- > 0) fs.writeFileSync(${JSON.stringify(path.join(dir, 'heartbeat'))}, 'x'); }, 200);
if (level === 0 && ${quits}) setTimeout(() => process.exit(5), 1200);
setTimeout(() => process.exit(0), 30000);
`);
  const pids = () => fs.readdirSync(dir).filter((f) => f.startsWith('pid-')).map((f) => Number(fs.readFileSync(path.join(dir, f), 'utf8'))).filter(Boolean);
  t.after(() => {
    for (const p of pids()) if (alive(p)) process.kill(p, 'SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const supervise = (seconds) => {
    const child = spawn(process.execPath, [SCRIPT, '--heartbeat', path.join(dir, 'heartbeat'), '--seconds', String(seconds), '--grace', String(GRACE), '--', process.execPath, file, '0'], { stdio: 'ignore' });
    return { child, done: new Promise((r) => { child.on('exit', (code) => r({ code, at: Date.now() })); }) };
  };
  return { dir, pids, supervise };
}
async function until(what) { for (let i = 0; i < 100; i += 1) { if (what()) return; await wait(50); } assert.fail('it did not happen in 5 seconds'); }

describe('supervise-run', { skip: process.platform === 'win32' ? 'could not measure: a process group is POSIX; the Windows branch (taskkill) has no test' : false }, () => {
  for (const deaf of [false, true]) {
    test(`the heartbeat stops: every process of the group is gone within the grace period${deaf ? ', also those that ignore the polite stop' : ''}`, async (t) => {
      const { dir, pids, supervise } = tree(t, { deaf });
      const { done } = supervise(1.5);
      const { code, at } = await done;
      assert.equal(code, 124);
      assert.equal(pids().length, 3);
      await wait(100);
      assert.deepEqual(pids().filter(alive), []);
      const silent = at - fs.statSync(path.join(dir, 'heartbeat')).mtimeMs;
      assert.ok(silent < 1500 + 500 + GRACE * 1000 + 1000, `${silent} ms after the last heartbeat`);
    });
  }
  test('it is not stopped while the heartbeat goes on, and its exit code is kept', async (t) => {
    const { pids, supervise } = tree(t, { beats: 1000, quits: true });
    assert.equal((await supervise(1).done).code, 5);
    await wait(100);
    assert.deepEqual(pids().filter(alive), [], 'and what it left behind is gone');
  });
  test('a person stops it: the whole group goes', async (t) => {
    const { pids, supervise } = tree(t, { beats: 1000, deaf: true });
    const { child, done } = supervise(20);
    await until(() => pids().length === 3);
    child.kill('SIGTERM');
    assert.equal((await done).code, 143);
    await wait(100);
    assert.deepEqual(pids().filter(alive), []);
  });
});

test('a wrong use: 64; a program that is not there: 127', async (t) => {
  const { dir } = tree(t);
  const run = (args) => new Promise((r) => { spawn(process.execPath, [SCRIPT, ...args], { stdio: 'ignore' }).on('exit', r); });
  const hb = ['--heartbeat', path.join(dir, 'heartbeat')];
  for (const args of [[], [...hb, '--seconds', '0', '--', 'x'], [...hb, '--seconds', 'soon', '--', 'x'], [...hb, '--seconds', '5'], [...hb, '--seconds', '5', '--minutes', '1', '--', 'x']]) assert.equal(await run(args), 64, args.join(' '));
  assert.equal(await run([...hb, '--seconds', '5', '--', path.join(dir, 'nothing')]), 127);
});
