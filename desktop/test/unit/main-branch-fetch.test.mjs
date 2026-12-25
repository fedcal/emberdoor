/** Who may approve is asked of the remote each time: an older copy of the rules never takes the place of an answer. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chmod, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { runProgram as run } from '../../src/computer/tasks/program.mjs';
import { taskRulesOf } from '../../src/core/tasks/rules.mjs';
import { inKernel } from '../repository.mjs';
import { commit, COPIES, git, group, HOME, inState, put, readerWith } from '../task-projects.mjs';

const { RULES } = await import(inKernel('test/task-contract-fixtures.mjs').href);
const [TASKS, TRACKER] = ['tasks.json', 'tracker.json'];
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const GOOD = json(RULES);
const NOBODY = json({ ...RULES, approvers: { analysis: [] } });
const FILES = { [inState(TASKS)]: GOOD, [inState(TRACKER)]: '{}\n' };
const main = readerWith();
/** Somebody else changes the files on the main branch of the remote. */
const send = async (theirs, files) => { await commit(theirs, files, 'two'); git(theirs, 'push', '-q', 'origin', 'main'); return git(theirs, 'rev-parse', 'HEAD'); };

test('an approver who was taken off the list on the remote is off it at once, without a fetch by the person', async () => {
  const { theirs, project } = await group(FILES);
  assert.equal(taskRulesOf(await main.read(project, TASKS)).state, 'found');
  const latest = await send(theirs, { [inState(TASKS)]: NOBODY });
  const found = await main.read(project, TASKS);
  assert.deepEqual([found.text, found.branch, found.commit], [NOBODY, 'main', latest]);
  assert.deepEqual([taskRulesOf(found).state, taskRulesOf(found).approvers], ['empty', []]);
});

test('a main branch that was written again, a clone without its past and ids of the other kind are read too', async () => {
  const again = await group(FILES);
  await put(again.theirs, { [inState(TASKS)]: NOBODY });
  git(again.theirs, 'commit', '-q', '-a', '--amend', '-m', 'other');
  git(again.theirs, 'push', '-q', '--force', 'origin', 'main');
  assert.equal((await main.read(again.project, TASKS)).text, NOBODY);
  for (const how of [{ clone: ['--depth=1'] }, { init: ['--object-format=sha256'] }]) {
    const { theirs, project } = await group(FILES, how);
    await send(theirs, { [inState(TASKS)]: NOBODY });
    assert.equal((await main.read(project, TASKS)).text, NOBODY, JSON.stringify(how));
  }
});

/** What makes the answer of the remote missing or another one, and the state that it gives. */
const NOT_ASKED = [
  ['the remote is gone', 'not-fetched', ({ remote }) => rm(remote, { recursive: true })],
  ['it says no main branch', 'not-fetched', ({ remote }) => { git(remote, 'update-ref', '--no-deref', 'HEAD', git(remote, 'rev-parse', 'main')); }],
  ['it has no commit on the main branch', 'not-fetched', ({ remote }) => { git(remote, 'update-ref', '-d', 'refs/heads/main'); }],
  ['the platform has another main branch by now', 'main-branch-differs', ({ remote }) => { git(remote, 'branch', 'trunk', 'main'); git(remote, 'symbolic-ref', 'HEAD', 'refs/heads/trunk'); }],
  ['this clone was told that a branch of a task is the main one', 'main-branch-differs', async ({ project }) => {
    git(project, 'checkout', '-q', '-b', 'PRE-70');
    await commit(project, { [inState(TASKS)]: NOBODY });
    git(project, 'push', '-q', 'origin', 'PRE-70');
    git(project, 'remote', 'set-head', 'origin', 'PRE-70');
  }],
  ['there is no address', 'not-fetched', ({ project }) => { git(project, 'config', '--unset', 'remote.origin.url'); }],
];

test('without the answer of the remote, or with another name, the rules are not read and nobody may approve', async () => {
  for (const [what, state, act] of NOT_ASKED) {
    const made = await group(FILES);
    await act(made);
    const found = await main.read(made.project, TASKS);
    assert.deepEqual([found.state, found.text], [state, null], what);
    const rules = taskRulesOf(found);
    assert.deepEqual([rules.state, rules.wasRead, rules.approvers, rules.members], [state, false, [], null], what);
  }
  const { project } = await group(FILES);
  const ended = { code: null, stdout: '', stderr: '', reason: 'timeout' };
  for (const at of ['ls-remote', 'fetch']) {
    const slow = readerWith({ run: (program, args, options) => (args.includes(at) ? ended : run(program, args, options)) });
    assert.equal((await slow.read(project, TASKS)).state, 'not-fetched', at);
  }
  assert.deepEqual(await readdir(COPIES), [], 'no copy is left, whatever happened');
  const nowhere = readerWith({}, { temporary: path.join(COPIES, 'none') });
  assert.equal((await nowhere.read(project, TASKS)).state, 'not-fetched', 'there is no place for the copy');
});

test('the project stays as it was, and only the rules are asked of the remote', async () => {
  const { theirs, project } = await group(FILES);
  await send(theirs, { [inState(TASKS)]: NOBODY, [inState(TRACKER)]: '{ "a": 1 }\n' });
  const all = async () => [git(project, 'for-each-ref'), (await readdir(path.join(project, '.git'), { recursive: true })).toSorted(), await readFile(path.join(project, '.git', 'config'), 'utf8')];
  const before = await all();
  assert.equal((await main.read(project, TASKS)).text, NOBODY);
  assert.deepEqual(await all(), before);
  assert.equal((await main.read(project, TRACKER)).text, '{}\n', 'the map is the one that was fetched last');
});

test('several files are asked of the remote together, all from one commit, and each has its own answer', async () => {
  const { theirs, remote, project } = await group(FILES);
  const latest = await send(theirs, { [inState(TASKS)]: NOBODY, [inState(TRACKER)]: '{ "a": 1 }\n' });
  const calls = [];
  const watching = readerWith({ run: (program, args, options) => { calls.push(args); return run(program, args, options); } });
  const found = await watching.latest(project, [TASKS, TRACKER]);
  assert.deepEqual([found[TASKS].text, found[TRACKER].text], [NOBODY, '{ "a": 1 }\n']);
  assert.deepEqual([found[TASKS].commit, found[TRACKER].commit, found[TRACKER].state, found[TRACKER].branch], [latest, latest, 'read', 'main']);
  assert.deepEqual(['ls-remote', 'fetch'].map((name) => calls.filter((args) => args.includes(name)).length), [1, 1]);
  git(theirs, 'rm', '-q', inState(TRACKER));
  git(theirs, 'commit', '-q', '-m', 'three');
  git(theirs, 'push', '-q', 'origin', 'main');
  const without = await main.latest(project, [TRACKER, TASKS]);
  assert.deepEqual([without[TRACKER].state, without[TRACKER].text, without[TASKS].state], ['absent', null, 'read'], 'one that is not there takes nothing from the other');
  await rm(remote, { recursive: true });
  const none = await main.latest(project, [TASKS, TRACKER]);
  assert.deepEqual([none[TASKS].state, none[TRACKER].state, none[TRACKER].text], ['not-fetched', 'not-fetched', null], 'and the older copy does not take its place');
  await assert.rejects(main.latest(project, [TASKS, 'other.json']), /no such file/);
  assert.deepEqual(await readdir(COPIES), []);
});

test('no program that the project names is started by the fetch', { skip: process.platform === 'win32' && 'the programs are scripts of a shell' }, async () => {
  const { project, remote } = await group(FILES);
  const [program, ran] = [path.join(project, 'program.sh'), path.join(project, 'ran')];
  await put(project, { 'program.sh': `#!/bin/sh\necho ran >> '${ran}'\nexit 1\n`, '.git/hooks/reference-transaction': `#!/bin/sh\necho ran >> '${ran}'\n` });
  for (const file of [program, path.join(project, '.git/hooks/reference-transaction')]) await chmod(file, 0o755);
  for (const [key, value] of [['remote.origin.uploadpack', program], ['core.sshCommand', program], ['core.gitProxy', program], ['core.fsmonitor', program], ['credential.helper', program], [`url.ext::${program} .insteadOf`, remote]]) git(project, 'config', key, value);
  assert.equal((await main.read(project, TASKS)).text, GOOD);
  git(project, 'config', '--unset', `url.ext::${program} .insteadOf`);
  for (const address of [`ext::${program}`, remote, `file://${remote}`]) {
    git(project, 'config', 'remote.origin.url', address);
    assert.equal((await readerWith({}, { protocols: undefined }).read(project, TASKS)).state, 'not-fetched', `${address}: the app asks over https and ssh alone`);
  }
  assert.equal(existsSync(ran), false);
});

test('git is started as the framework starts it: the project is only read, and only two commands reach the remote', async () => {
  const { project } = await group(FILES);
  const calls = [];
  const watching = readerWith({ run: (program, args, options) => { calls.push({ program, args, options }); return run(program, args, options); } });
  assert.equal((await watching.read(project, TASKS)).text, GOOD);
  const asked = calls.length;
  assert.equal((await watching.read(project, TRACKER)).state, 'read');
  const safe = readFileSync(inKernel('lib/safe-git.mjs'), 'utf8');
  const [settings, variables] = [/const OVERRIDES = \[([\s\S]*?)\n\];/.exec(safe)[1].matchAll(/^ {2}'([^']+)'/gm), /const ENVIRONMENT = \{(.*)\};/.exec(safe)[1].matchAll(/(\w+): '([^']*)'/g)].map((all) => [...all].map((one) => one.slice(1)));
  assert.ok(settings.length >= 5 && variables.length >= 4 && asked >= 10);
  const remote = [];
  for (const [index, { program, args, options: { env, cwd, timeoutMs } }] of calls.entries()) {
    for (const [setting] of [...settings, ['core.commitGraph=false']]) assert.equal(args[args.indexOf(setting) - 1], '-c', setting);
    const reaches = args.includes('ls-remote') || args.includes('fetch');
    if (reaches) remote.push([index < asked, env.GIT_ALLOW_PROTOCOL]);
    for (const [name, value] of [...variables, ['GIT_NO_REPLACE_OBJECTS', '1']]) if (!reaches || name !== 'GIT_ALLOW_PROTOCOL') assert.equal(env[name], value, name);
    assert.ok(path.isAbsolute(program) && cwd === HOME && timeoutMs > 0);
    if (args.includes(project)) assert.ok(['rev-parse', 'symbolic-ref', 'config', 'ls-tree', 'cat-file'].includes(args[args.indexOf(project) + 1]) && !reaches, args.join(' '));
  }
  assert.deepEqual(remote, [[true, 'file'], [true, 'file']], 'and none of them for the map');
});

