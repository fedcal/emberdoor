import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { run } from '../../src/computer/run.mjs';

test('a program that the system does not even try to start is an answer, never an error', async () => {
  // Node.js refuses this argument before it starts anything, as it refuses a .cmd file on Windows.
  const never = await run(process.execPath, ['a\0b'], { timeoutMs: 1000 });
  assert.deepEqual(never, { code: null, stdout: '', stderr: '', reason: 'ERR_INVALID_ARG_VALUE' });
  assert.deepEqual(await run('/gone/program', [], { timeoutMs: 1000 }), { code: null, stdout: '', stderr: '', reason: 'ENOENT' });
});

/**
 * A stand-in for Claude Code: `slow.mjs <name> <milliseconds> <letters>` notes that it began, waits, notes that it saved
 * what it had to save, and only then prints. One that is cut off leaves no "saved".
 */
const SLOW = `import { appendFileSync } from 'node:fs';
const [, , name, wait, letters] = process.argv;
const note = (what) => appendFileSync(new URL('./notes', import.meta.url), what + ' ' + name + '\\n');
note('began');
if (Number(letters) > 100) process.stdout.write('x'.repeat(Number(letters)));
setTimeout(() => { note('saved'); process.stdout.write('done ' + name, () => note('ended')); }, Number(wait));
`;
let folder;
let slow;
before(async () => { folder = await mkdtemp(path.join(os.tmpdir(), 'run-')); slow = path.join(folder, 'slow.mjs'); await writeFile(slow, SLOW); });
after(() => rm(folder, { recursive: true, force: true }));
const notes = async () => (await readFile(path.join(folder, 'notes'), 'utf8').catch(() => '')).split('\n');
async function until(note) {
  for (let i = 0; i < 200; i += 1) { if ((await notes()).includes(note)) return true; await pause(50); }
  return false;
}
const ask = (name, wait, { letters = 0, timeoutMs = 10_000, signal } = {}) => run(process.execPath, [slow, name, String(wait), String(letters)], { cwd: folder, env: process.env, timeoutMs, signal, toEnd: true });

test('a program that has to come to its end answers like any other', async () => {
  assert.deepEqual(await ask('plain', 0), { code: 0, stdout: 'done plain', stderr: '', reason: null });
  assert.equal((await run(process.execPath, ['-e', 'process.exit(3)'], { timeoutMs: 10_000, toEnd: true })).code, 3);
  assert.equal((await run('/gone/program', [], { timeoutMs: 1000, toEnd: true })).reason, 'ENOENT');
  assert.equal((await run(process.execPath, ['a\0b'], { timeoutMs: 1000, toEnd: true })).reason, 'ERR_INVALID_ARG_VALUE');
  assert.equal((await ask('again', 0)).code, 0, 'one that did not start does not keep the place');
});

test('when its time is over only the waiting ends, and the program comes to its end', async () => {
  assert.deepEqual(await ask('late', 1500, { timeoutMs: 700 }), { code: null, stdout: '', stderr: '', reason: 'timeout' });
  assert.ok(!(await notes()).includes('saved late'), 'the answer came first');
  assert.ok(await until('ended late'), 'it was cut off');
});

test('when nobody waits any more the program that began comes to its end, and one that did not begin never does', async () => {
  const left = new AbortController();
  const answer = ask('left', 1000, { signal: left.signal });
  assert.ok(await until('began left'));
  left.abort();
  assert.equal((await answer).reason, 'stopped');
  assert.ok(!(await notes()).includes('saved left'));
  assert.equal((await ask('never', 0, { signal: left.signal })).reason, 'stopped');
  assert.ok(await until('ended left'), 'it was cut off');
  assert.ok(!(await notes()).includes('began never'));
});

test('one that prints too much is read to its end, and what it printed is not kept', async () => {
  assert.deepEqual(await ask('long', 500, { letters: 5 * 1024 * 1024 }), { code: null, stdout: '', stderr: '', reason: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' });
  assert.ok(await until('ended long'), 'it was cut off, or stood still on a full pipe');
});

test('a second one waits until the first has ended, also when nobody waits for the first', async () => {
  const [first, second, third] = await Promise.all([ask('one', 1200, { timeoutMs: 600 }), ask('two', 0), ask('three', 0, { timeoutMs: 300 })]);
  assert.deepEqual([first.reason, second.stdout, third.reason], ['timeout', 'done two', 'timeout']);
  const said = await notes();
  assert.ok(said.indexOf('began two') > said.indexOf('saved one'), 'two at once');
  assert.ok(!said.includes('began three'), 'its time was over before its turn');
});

test('another program does not wait for it', async () => {
  const other = path.join(folder, path.basename(process.execPath));
  await copyFile(process.execPath, other);
  const going = ask('busy', 1500);
  assert.ok(await until('began busy'));
  const answer = await run(other, ['-e', 'console.log(1)'], { timeoutMs: 10_000, env: process.env, toEnd: true });
  assert.ok(!(await notes()).includes('saved busy'), answer.reason ?? 'it waited');
  await going;
});

test('when the app closes the program goes on alone to what it has to save', { skip: process.platform === 'win32' && 'there it ends with the app' }, async () => {
  const module = fileURLToPath(new URL('../../src/computer/run.mjs', import.meta.url));
  const app = path.join(folder, 'app.mjs');
  await writeFile(app, `import { run } from ${JSON.stringify(module)};
run(process.execPath, [${JSON.stringify(slow)}, 'alone', '1500', '0'], { timeoutMs: 10000, env: process.env, toEnd: true });
setInterval(() => {}, 1000);`);
  const running = spawn(process.execPath, [app], { stdio: 'ignore', detached: true });
  assert.ok(await until('began alone'));
  process.kill(-running.pid, 'SIGINT'); // as Ctrl+C in the terminal that the app was started from: the whole group hears it
  await once(running, 'exit');
  assert.ok(!(await notes()).includes('saved alone'));
  assert.ok(await until('saved alone'), 'it ended with the app');
});
