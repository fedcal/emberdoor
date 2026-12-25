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
 * A stand-in for Claude Code: `slow.mjs <name> <go|held> <letters>` notes that it began, notes that it saved what it had
 * to save, and only then prints. One that is cut off leaves no "saved". A held one stays until the test releases it, so
 * that no test depends on how fast the computer is; it leaves by itself when the folder of the tests is gone.
 */
const SLOW = `import { appendFileSync, existsSync } from 'node:fs';
const [, , name, how, letters] = process.argv;
const at = (file) => new URL('./' + file, import.meta.url);
const note = (what) => appendFileSync(at('notes'), what + ' ' + name + '\\n');
const finish = () => { note('saved'); process.stdout.write('done ' + name, () => note('ended')); };
note('began');
if (Number(letters) > 0) process.stdout.write('x'.repeat(Number(letters)));
if (how === 'go') finish();
else {
  const look = setInterval(() => {
    if (!existsSync(at('slow.mjs'))) process.exit(1);
    if (existsSync(at('release-' + name))) { clearInterval(look); finish(); }
  }, 20);
}
`;
/** The number of an open file that Node.js does not close by itself in what it starts. */
const OPEN = 40;
let folder;
let slow;
before(async () => { folder = await mkdtemp(path.join(os.tmpdir(), 'run-')); slow = path.join(folder, 'slow.mjs'); await writeFile(slow, SLOW); });
after(() => rm(folder, { recursive: true, force: true }));
const notes = async () => (await readFile(path.join(folder, 'notes'), 'utf8').catch(() => '')).split('\n');
async function until(note) {
  for (let i = 0; i < 200; i += 1) { if ((await notes()).includes(note)) return true; await pause(50); }
  return false;
}
const ask = (name, { held = false, letters = 0, timeoutMs = 10_000, signal } = {}) => run(process.execPath, [slow, name, held ? 'held' : 'go', String(letters)], { cwd: folder, env: process.env, timeoutMs, signal, toEnd: true });
const release = (name) => writeFile(path.join(folder, `release-${name}`), '');
/** Released also when the test fails: the next one would wait for its place. */
const hold = (t, name, options) => { t.after(() => release(name)); return ask(name, { ...options, held: true }); };

test('a program that has to come to its end answers like any other', async () => {
  assert.deepEqual(await ask('plain'), { code: 0, stdout: 'done plain', stderr: '', reason: null });
  assert.equal((await run(process.execPath, ['-e', 'process.exit(3)'], { timeoutMs: 10_000, toEnd: true })).code, 3);
  assert.equal((await run('/gone/program', [], { timeoutMs: 1000, toEnd: true })).reason, 'ENOENT');
  assert.equal((await run(process.execPath, ['a\0b'], { timeoutMs: 1000, toEnd: true })).reason, 'ERR_INVALID_ARG_VALUE');
  assert.equal((await ask('again')).code, 0, 'one that did not start does not keep the place');
});

test('when its time is over only the waiting ends, and the program comes to its end', async (t) => {
  assert.deepEqual(await hold(t, 'late', { timeoutMs: 700 }), { code: null, stdout: '', stderr: '', reason: 'timeout' });
  await release('late');
  assert.ok(await until('ended late'), 'it was cut off');
});

test('when nobody waits any more the program that began comes to its end, and one that did not begin never does', async (t) => {
  const left = new AbortController();
  const answer = hold(t, 'left', { signal: left.signal });
  assert.ok(await until('began left'));
  left.abort();
  assert.equal((await answer).reason, 'stopped');
  assert.equal((await ask('never', { signal: left.signal })).reason, 'stopped');
  await release('left');
  assert.ok(await until('ended left'), 'it was cut off');
  assert.ok(!(await notes()).includes('began never'));
});

test('one that prints too much is read to its end, and what it printed is not kept', async (t) => {
  assert.deepEqual(await hold(t, 'long', { letters: 5 * 1024 * 1024 }), { code: null, stdout: '', stderr: '', reason: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' });
  await release('long');
  assert.ok(await until('ended long'), 'it was cut off, or stood still on a full pipe');
});

test('a second one waits until the first has ended, also when nobody waits for the first', async (t) => {
  await ask('before'); // the one of the test before may still be leaving, and the first must not wait for its place
  const [one, two, three] = [hold(t, 'one', { timeoutMs: 600 }), ask('two'), ask('three', { timeoutMs: 300 })];
  assert.deepEqual([(await one).reason, (await three).reason], ['timeout', 'timeout']);
  await release('one');
  assert.equal((await two).stdout, 'done two');
  const said = await notes();
  assert.ok(said.includes('saved one') && said.indexOf('began two') > said.indexOf('saved one'), 'two at once');
  assert.ok(!said.includes('began three'), 'its time was over before its turn');
});

test('another program does not wait for it', async (t) => {
  const other = path.join(folder, path.basename(process.execPath));
  await copyFile(process.execPath, other);
  const going = hold(t, 'busy');
  assert.ok(await until('began busy'));
  // The first is released only after this answer: a second one that waited for it would have none.
  const answer = await run(other, ['-e', 'console.log(1)'], { timeoutMs: 10_000, env: process.env, toEnd: true });
  assert.deepEqual([answer.stdout.trim(), answer.reason], ['1', null]);
  await release('busy');
  await going;
});

test('when the app closes the program goes on alone to what it has to save', { skip: process.platform === 'win32' && 'there it ends with the app' }, async (t) => {
  const module = fileURLToPath(new URL('../../src/computer/run.mjs', import.meta.url));
  const app = path.join(folder, 'app.mjs');
  await writeFile(app, `import { run } from ${JSON.stringify(module)};
run(process.execPath, [${JSON.stringify(slow)}, 'alone', 'held', '0'], { timeoutMs: 10000, env: process.env, toEnd: true });
setInterval(() => {}, 1000);`);
  const running = spawn(process.execPath, [app], { stdio: 'ignore', detached: true });
  t.after(async () => { running.kill('SIGKILL'); await release('alone'); });
  assert.ok(await until('began alone'));
  process.kill(-running.pid, 'SIGINT'); // as Ctrl+C in the terminal that the app was started from: the whole group hears it
  await once(running, 'exit');
  await release('alone');
  assert.ok(await until('saved alone'), 'it ended with the app');
});

test('the program that goes on alone holds nothing that the app had open', { skip: process.platform !== 'linux' && 'only Linux gives a program what the app has open' }, async (t) => {
  const module = fileURLToPath(new URL('../../src/computer/run.mjs', import.meta.url));
  const app = path.join(folder, 'open.mjs');
  await writeFile(app, `import { run } from ${JSON.stringify(module)};
run(process.execPath, [${JSON.stringify(slow)}, 'heir', 'held', '0'], { timeoutMs: 10000, env: process.env, toEnd: true });
setInterval(() => {}, 1000);`);
  // Like the files and sockets of Chromium, this one goes to every program that is started. Node.js closes the low numbers itself.
  const stdio = ['ignore', 'ignore', 'ignore'];
  stdio[OPEN] = 'pipe';
  const running = spawn(process.execPath, [app], { stdio: Array.from(stdio, (how) => how ?? 'ignore') });
  t.after(async () => { running.kill('SIGKILL'); await release('heir'); });
  let isClosed = false;
  running.once('close', () => { isClosed = true; });
  assert.ok(await until('began heir'));
  running.kill('SIGKILL');
  for (let i = 0; i < 200 && !isClosed; i += 1) await pause(50);
  assert.ok(isClosed, 'what the app had open is still open');
  assert.ok(!(await notes()).includes('saved heir'), 'it did not go on');
  await release('heir');
  assert.ok(await until('saved heir'));
});
