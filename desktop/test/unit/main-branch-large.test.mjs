/** A large repository does not keep anybody from approving: the remote is asked to leave out what is longer than the rules may be. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { runProgram as run } from '../../src/computer/tasks/program.mjs';
import { MAX_BYTES, taskRulesOf } from '../../src/core/tasks/rules.mjs';
import { inKernel } from '../repository.mjs';
import { described, git, group, inState, place, readerWith } from '../task-projects.mjs';

const { RULES } = await import(inKernel('test/task-contract-fixtures.mjs').href);
const TASKS = 'tasks.json';
const GOOD = `${JSON.stringify(RULES, null, 2)}\n`;
const MIB = 1024 * 1024;
/** The rules with spaces after them, so that the file is this long. */
const long = (bytes) => GOOD.padEnd(bytes, ' ');

/** What a server does when it is asked to leave something out. */
const SERVERS = {
  'does it': { 'uploadpack.allowFilter': 'true' },
  'does not know how': { 'uploadpack.allowFilter': 'false' },
  'refuses it': { 'uploadpack.allowFilter': 'true', 'uploadpackfilter.blob:limit.allow': 'false' },
};
async function serving(settings, files) {
  const made = await group(files);
  for (const [key, value] of Object.entries(settings)) git(made.remote, 'config', key, value);
  return made;
}
async function sizeOf(folder) {
  const names = await readdir(folder, { recursive: true });
  const sizes = await Promise.all(names.map(async (name) => { const { size, isFile } = await stat(path.join(folder, name)).then((one) => ({ size: one.size, isFile: one.isFile() })); return isFile ? size : 0; }));
  return sizes.reduce((sum, one) => sum + one, 0);
}
/** Reads the rules, and says how large what was fetched is, how often git asked for it, and how often a server was started. */
async function measured(project) {
  const trace = place('trace');
  let [size, fetches] = [0, 0];
  const { env } = await described.describe({});
  const reader = readerWith({ env: { ...env, GIT_TRACE: trace }, run: async (program, args, options) => {
    const ended = await run(program, args, options);
    if (args.includes('fetch')) { fetches += 1; size = await sizeOf(args[args.indexOf('--git-dir') + 1]); }
    return ended;
  } });
  const found = await reader.read(project, TASKS);
  const servers = (await readFile(trace, 'utf8')).split('\n').filter((line) => line.includes('built-in: git upload-pack')).length;
  return { found, size, fetches, servers };
}

test('what is longer than the rules may be is not fetched, however large the repository is', async () => {
  const { project } = await serving(SERVERS['does it'], { [inState(TASKS)]: GOOD, 'film.bin': randomBytes(8 * MIB) });
  const { found, size, fetches } = await measured(project);
  assert.deepEqual([found.state, found.text, fetches], ['read', GOOD, 1]);
  assert.ok(size > 0 && size < MIB, `${size} bytes`);
});

test('a server that does not leave anything out, or refuses to, still gives the rules', async () => {
  for (const [what, times] of [['does not know how', 1], ['refuses it', 2]]) {
    const { project } = await serving(SERVERS[what], { [inState(TASKS)]: GOOD, 'film.bin': randomBytes(2 * MIB) });
    const { found, size, fetches } = await measured(project);
    assert.deepEqual([found.state, found.text, fetches], ['read', GOOD, times], what);
    assert.ok(size > 2 * MIB, `${what}: all of it came`);
  }
});

test('rules over the limit are too large and never absent, whatever the server does, and the longest that may be are read', async () => {
  for (const [what, settings] of Object.entries(SERVERS)) {
    const over = await serving(settings, { [inState(TASKS)]: long(MAX_BYTES + 1) });
    const { found, servers, fetches } = await measured(over.project);
    assert.deepEqual([found.state, found.text], ['size', null], what);
    assert.deepEqual([taskRulesOf(found).state, taskRulesOf(found).wasRead, taskRulesOf(found).approvers], ['size', false, []], what);
    assert.equal(servers, 1 + fetches, `${what}: the file that was left out is asked for by nobody`);
    const just = await serving(settings, { [inState(TASKS)]: long(MAX_BYTES) });
    assert.equal((await readerWith().read(just.project, TASKS)).text, long(MAX_BYTES), what);
  }
});

test('a file that is missing without having been left out is not read, and is not called too large', async () => {
  const { project } = await serving(SERVERS['refuses it'], { [inState(TASKS)]: GOOD });
  const missing = { code: 128, stdout: '', stderr: 'fatal: git cat-file: could not get object info', reason: null };
  const reader = readerWith({ run: (program, args, options) => (args.includes('-s') ? missing : run(program, args, options)) });
  assert.equal((await reader.read(project, TASKS)).state, 'unreadable');
  const { project: other } = await serving(SERVERS['does it'], { [inState(TASKS)]: GOOD });
  assert.equal((await reader.read(other, TASKS)).state, 'unreadable', 'it is there, and git could not say how long it is');
});
