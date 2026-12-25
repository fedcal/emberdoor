/** The two stand-ins that the slices of the tasks are tested against: a `gh`, and a platform in memory. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { REASONS } from '../../src/core/tasks/platform.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { answerAsPlatform } from '../e2e/stand-in-gh.mjs';
import { ANSWERS as OF_THE_REMOTE, PATHS } from '../github.mjs';
import { createStandInPlatform, taskFrom } from '../tasks/platform.mjs';

async function home(t) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-gh-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await mkdir(path.join(folder, 'bin'));
  return { home: folder };
}
/** Started by Node.js itself, so that it runs on a system that does not read the first line of a script. */
const gh = (s, args, input = '') => new Promise((resolve) => {
  const child = execFile(process.execPath, [path.join(s.home, 'bin', 'gh'), ...args], (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
  // The stand-in may answer and end before its input is closed, as a real program may.
  child.stdin.on('error', () => {});
  child.stdin.end(input);
});
const lines = async (s, name) => (await readFile(path.join(s.home, name), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
const bodyOf = ({ stdout }) => JSON.parse(stdout.split(/\r?\n\r?\n/).at(-1));

test('the stand-in for gh answers what the file of each slice says, and writes down what it was asked', async (t) => {
  const s = await home(t);
  await answerAsPlatform(s);
  const repository = await gh(s, ['api', '--include', PATHS.repository]);
  assert.deepEqual([repository.code, bodyOf(repository)], [0, OF_THE_REMOTE[PATHS.repository]]);
  assert.match(repository.stdout, /^HTTP\/2\.0 200/);
  const nothing = await gh(s, ['api', '--include', 'repos/acme/nothing']);
  assert.equal(nothing.code, 1);
  assert.match(nothing.stdout, /^HTTP\/2\.0 404/);
  assert.deepEqual(await lines(s, 'gh.txt'), [['api', '--include', PATHS.repository], ['api', '--include', 'repos/acme/nothing']]);
});

test('it can change its answer between two questions, refuse, be late, and give no answer; what was sent is kept apart', async (t) => {
  const s = await home(t);
  const issue = 'repos/example/orders/issues/70';
  await answerAsPlatform(s, {
    changes: { [PATHS.repository]: { full_name: 'other/name' } },
    answers: { [issue]: [{ body: { state: 'open' } }, { body: { state: 'closed' }, wait: 30 }], [`PATCH ${issue}`]: { code: 403, body: { message: 'no' }, headers: { 'X-GitHub-Request-Id': 'one' } }, 'repos/example/gone': { ends: 1 } },
  });
  assert.equal(bodyOf(await gh(s, ['api', '--include', PATHS.repository])).full_name, 'other/name');
  assert.deepEqual([bodyOf(await gh(s, ['api', issue])).state, bodyOf(await gh(s, ['api', issue])).state, bodyOf(await gh(s, ['api', issue])).state], ['open', 'closed', 'closed'], 'the last answer stays');
  const refused = await gh(s, ['api', '--include', '--method', 'PATCH', '--input', '-', issue], '{"state":"closed"}');
  assert.equal(refused.code, 1);
  assert.match(refused.stdout, /403[\s\S]*X-GitHub-Request-Id: one/);
  const silent = await gh(s, ['api', '--include', 'repos/example/gone']);
  assert.deepEqual([silent.code, silent.stdout], [1, '']);
  assert.deepEqual(await lines(s, 'gh-sent.txt'), [{ asked: `PATCH ${issue}`, input: '{"state":"closed"}' }]);
  assert.ok((await lines(s, 'gh.txt')).every(Array.isArray));
});

const TASKS = [taskFrom({ sourceId: '70', title: 'Export' }), taskFrom({ sourceId: '71', title: 'Import', assignees: ['9919'] }), taskFrom({ sourceId: '72', title: 'Print' })];
const [ONE] = TASKS;

test('the platform in memory answers as interface 2.1 says, with records that are whole', async () => {
  const platform = createStandInPlatform({ tasks: TASKS });
  for (const task of TASKS) assert.deepEqual(problemsOf(task), []);
  assert.deepEqual(await platform.read(ONE.id), { state: 'ok', value: ONE, at: ONE.readAt });
  assert.deepEqual(await platform.read('github:example/orders#99'), { state: 'not-read', reason: 'not-found-or-no-right' });
  assert.deepEqual((await platform.places()).value.map(({ id }) => id), ['example/orders']);
  const { value } = await platform.abilities('example/orders');
  assert.deepEqual([value.account.provider, value.can.merge], ['github', true]);
  const pages = [];
  assert.equal((await platform.list('example/orders', {}, (n) => pages.push(n), new AbortController().signal)).value.length, 3);
  assert.deepEqual(pages, [2, 3]);
  assert.deepEqual(platform.asked.map(([name]) => name), ['read', 'read', 'places', 'abilities', 'list']);
});

test('it can refuse, be late, change between two readings, answer twice, and be stopped half way', async () => {
  const refused = createStandInPlatform({ tasks: TASKS, refuse: { read: 'too-many-requests', list: 'no-network' } });
  assert.deepEqual([(await refused.read(ONE.id)).reason, (await refused.list('example/orders', {}, () => {}, new AbortController().signal)).reason], ['too-many-requests', 'no-network']);
  assert.throws(() => createStandInPlatform({ refuse: { read: 'because' } }), /because/);

  const changing = createStandInPlatform({ tasks: TASKS });
  const first = await changing.read(ONE.id);
  changing.change(ONE.id, { title: { read: 'Export all' } });
  assert.deepEqual([first.value.fields.title.read, (await changing.read(ONE.id)).value.fields.title.read], ['Export', 'Export all']);
  assert.equal(ONE.fields.title.read, 'Export', 'what was given is not changed');

  const late = createStandInPlatform({ tasks: TASKS, late: true });
  let there = false;
  const reading = late.read(ONE.id).then((answer) => { there = true; return answer; });
  await new Promise(setImmediate);
  assert.equal(there, false);
  late.answerNow();
  assert.equal((await reading).state, 'ok');

  const twice = [];
  createStandInPlatform({ tasks: TASKS, twice: true }).list('example/orders', {}, (n) => twice.push(n), new AbortController().signal);
  await new Promise(setImmediate);
  assert.deepEqual(twice, [2, 2, 3, 3], 'the same page is announced again');

  const stop = new AbortController();
  const stopped = await createStandInPlatform({ tasks: TASKS }).list('example/orders', {}, () => stop.abort(), stop.signal);
  assert.deepEqual([stopped.state, stopped.reason, stopped.value.length], ['partial', 'stopped', 2]);
  assert.ok(REASONS.includes(stopped.reason));
});
