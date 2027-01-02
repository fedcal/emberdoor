// M153 · an object that git cannot find while a look runs: git leaves it out of an answer for many and still ends with
// exit 0. What is missing is never "there is none": the look stops, nothing is written, and no check gets better.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { run } from '../lib/cli.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { APPROVER, AUTHOR, analysed } from './fixtures/analysis.mjs';
import { person, releaseFacts, taskFacts } from './fixtures/history.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { resultOf } from './fixtures/results-table.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const TASK = { task: 'ORD-142' };
const RELEASE = { release: 'r-7' };
const SEEN = 'refs/emberdoor/delivery';
const conclusions = () => Object.values(p.state.checks).map((c) => c.conclusion);
const commandOf = (args) => args.find((a, i) => !a.startsWith('-') && args[i - 1] !== '-c');

/** Take the object that `name` stands for out of the clone; the function that it gives puts it back. */
function takeAway(root, name) {
  const id = git(root, ['rev-parse', name]);
  const file = path.join(root, '.git', 'objects', id.slice(0, 2), id.slice(2));
  const aside = path.join(root, '.git', `aside-${id}`);
  fs.renameSync(file, aside);
  return () => fs.renameSync(aside, file);
}
/** What starts git, with that object away while the first `command` runs, and only then. */
function awayDuring(root, command, name, start = spawnSync) {
  let isDone = false;
  return Object.assign((program, args, options) => {
    if (isDone || commandOf(args) !== command) return start(program, args, options);
    isDone = true;
    const back = takeAway(root, name);
    try { return start(program, args, options); } finally { back(); }
  }, { wasAsked: () => isDone });
}
/** Every object of a clone that came in a pack, as a file of its own, so that one can be taken away. */
function unpacked(root) {
  const pack = path.join(root, '.git', 'objects', 'pack');
  for (const name of fs.readdirSync(pack).filter((f) => f.endsWith('.pack'))) {
    const bytes = fs.readFileSync(path.join(pack, name));
    for (const f of fs.readdirSync(pack).filter((x) => x.startsWith(name.slice(0, -5)))) fs.rmSync(path.join(pack, f), { force: true });
    assert.equal(spawnSync('git', ['unpack-objects', '-q'], { cwd: root, input: bytes }).status, 0);
  }
  return root;
}
const project = async (more = {}) => {
  p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() }, ...more });
  return unpacked(p.clone());
};
const look = (root, options, spawn) => reconcile(p.ctx(root, spawn ? { spawn } : {}), options);

/** The look stops, or says that it could not measure; the record is as it was, and nothing says `success`. */
async function provesNothing(root, options, spawn, reason) {
  const before = p.record();
  let report;
  try { report = await look(root, options, spawn); } catch (err) { assert.match(err.message, reason); }
  if (report) assert.deepEqual([report.exitCode, reason.test(JSON.stringify(report))], [2, true], JSON.stringify(report));
  assert.deepEqual(p.record(), before, 'nothing was written');
  assert.ok(!conclusions().includes('success'), JSON.stringify(conclusions()));
}

describe('the newest commit of the record is not there while the history is read', () => {
  const HISTORY = /git could not read the history/;

  test('it holds a failed result that the platform shows no more: the task is not delivered', async () => {
    const root = await project();
    assert.equal((await look(root, RELEASE)).exitCode, 0);
    const whole = p.state.releases['r-7'];
    p.state.releases['r-7'] = { ...whole, tests: [...whole.tests, resultOf('release', 200, { kind: 'verify', environment: 'production', status: 'fail' })] };
    assert.equal((await look(root, RELEASE)).exitCode, 1);
    p.state.releases['r-7'] = whole;
    const spawn = awayDuring(root, 'diff-tree', SEEN);
    await provesNothing(root, TASK, spawn, HISTORY);
    assert.ok(spawn.wasAsked());
    const r = await look(root, TASK);
    assert.deepEqual([r.exitCode, r.subjects.find((s) => s.kind === 'task').state, conclusions()], [2, 'in_release', ['pending']], 'and with the commit there, the result counts');
  });

  test('it holds the steps of a release, and the delivery file is another one now: none of them is written again', async () => {
    const root = await project();
    assert.equal((await look(root, RELEASE)).exitCode, 0);
    p.changeTenant(() => {});
    await provesNothing(root, RELEASE, awayDuring(root, 'diff-tree', SEEN), HISTORY);
    const r = await look(root, RELEASE);
    assert.deepEqual([r.exitCode, r.subjects[0].added], [0, []], JSON.stringify(r));
  });

  test('verify-ledger does not call intact a history that it did not see whole: exit 2', async () => {
    const root = await project();
    await look(root, RELEASE);
    await look(root, TASK);
    const offline = async (spawn) => {
      const said = [];
      const own = { ...kernel, askGit: (dir, args, options) => kernel.askGit(dir, args, { ...options, spawn }) };
      const status = await run(['verify-ledger', '--json'], { root, kernel: own, env: p.home(), out: (s) => said.push(s), errOut: (s) => said.push(s) });
      return [status, JSON.parse(said.join('')).verdict];
    };
    assert.deepEqual(await offline(spawnSync), [0, 'intact']);
    for (const name of [SEEN, `${SEEN}^`]) assert.deepEqual(await offline(awayDuring(root, 'diff-tree', name)), [2, 'could-not-measure'], name);
  });
});

describe('a file of the group is there and its bytes are not: it is never taken for one that nobody wrote', () => {
  const [older, newer] = STATE_DIRS.slice(-2);
  /** A commit of the default branch that holds these files as well, and a clone of it. */
  async function withFiles(files) {
    p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
    const seed = path.join(path.dirname(p.remote), 'seed');
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.join(seed, path.dirname(file)), { recursive: true });
      fs.writeFileSync(path.join(seed, file), text);
    }
    git(seed, ['add', '-A']);
    git(seed, ['commit', '-q', '-m', 'more']);
    git(seed, ['push', '-q', p.remote, 'main']);
    return unpacked(p.clone());
  }
  const differs = () => JSON.stringify(tenant((t) => { t.environments[1].approvers = [person('7777')]; }));

  for (const [what, name] of [['the file', `${older}/delivery.json`], ['its folder', older], ['the root folder', '']]) {
    test(`two delivery files that differ, and ${what} of one cannot be read: the other one does not govern alone`, async () => {
      const root = await withFiles({ [`${older}/delivery.json`]: differs() });
      const r = await look(root, RELEASE);
      assert.deepEqual([r.exitCode, /they differ/.test(r.reason)], [2, true], 'with both of them there');
      takeAway(root, `HEAD:${name}`);
      await provesNothing(root, RELEASE, undefined, /could not (be )?read/);
      assert.deepEqual(p.record(), {});
    });
  }

  test('the rules of the tasks: nobody may approve an analysis, and the task does not begin without one', async () => {
    const root = await withFiles({ [`${newer}/tasks.json`]: JSON.stringify({ schema: 'task-rules.v1', members: [AUTHOR], approvers: { analysis: [APPROVER] } }) });
    p.state.tasks['ORD-142'] = analysed();
    const back = takeAway(root, `HEAD:${newer}/tasks.json`);
    const r = await look(root, TASK);
    const task = r.subjects.find((s) => s.kind === 'task');
    assert.deepEqual([r.exitCode, /tasks\.json on the default branch cannot be read, so nobody may approve an analysis/.test(task.reason), conclusions()], [2, true, ['pending']], JSON.stringify(r));
    back();
    assert.equal((await look(unpacked(p.clone()), TASK)).subjects.find((s) => s.kind === 'task').state, 'merged', 'with the rules there, the task goes on');
  });
});

describe('the record of this clone cannot be read', () => {
  test('a file of it is missing: the look stops, and does not go on with the others', async () => {
    const root = await project();
    assert.equal((await look(root, RELEASE)).exitCode, 0);
    takeAway(root, `${SEEN}:releases/r-7/3.json`);
    await provesNothing(root, TASK, undefined, /git could not read a file of the record/);
  });

  test('git gives no history: it is not an empty one', async () => {
    const root = await project();
    assert.equal((await look(root, RELEASE)).exitCode, 0);
    for (const command of ['rev-list', 'diff-tree']) {
      const spawn = (program, args, options) => (commandOf(args) === command ? { status: 128, stdout: Buffer.alloc(0) } : spawnSync(program, args, options));
      await provesNothing(root, TASK, spawn, /git could not read the history/);
    }
  });
});
