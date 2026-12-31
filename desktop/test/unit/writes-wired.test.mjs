/** The path for writing as the app puts it together: with the project, the dialog and the history that the real wiring gives it. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import * as files from '../../src/computer/files.mjs';
import { run } from '../../src/computer/run.mjs';
import { createAdapters } from '../../src/computer/tasks/index.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { createTaskServices } from '../../src/services/tasks/index.mjs';
import { hostToAssemble } from '../host.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { JIRA_PLACE, JIRA_TASK, ME } from '../tasks/jira.mjs';
import { createStandInWriter } from '../tasks/writer.mjs';

const TASK = 'github:example/orders#70';
const MOVE = { kind: 'state', place: 'example/orders', target: TASK, with: { item: null, from: 'Todo', to: 'Done' } };
const EXAMPLE = /example-open/;
const homes = [];
after(() => Promise.all(homes.map((home) => rm(home, { recursive: true, force: true }))));

async function wired({ during = () => {}, writer = createStandInWriter() } = {}) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'wired-'));
  homes.push(home);
  const env = { PATH: process.env.PATH, HOME: home };
  let kept;
  const host = hostToAssemble({
    dataStore: createMemoryStore().store, cycle: { read: async () => [] }, env, chooseFolder: async () => home,
    askToConfirm: async () => { await during(kept.given); return true; },
    workbench: createWorkbench({ env, platform: process.platform, home, files, run }),
  });
  const join = async (given) => {
    const adapters = createAdapters(given);
    kept = { given, adapters, tasks: await createTaskServices({ ...given, ...adapters, githubWrite: writer, runOf: () => null }) };
    return { tasks: kept.tasks };
  };
  await createCommands([], host, { join });
  await kept.given.project.choose();
  return { ...kept, home, writer };
}

test('one write through the services of the app is in the history of its task, and is over', async () => {
  const { tasks, writer } = await wired();
  const { preview } = await tasks.writes.prepare(MOVE);
  assert.equal((await tasks.writes.send(preview.id)).outcome, 'done');
  assert.deepEqual([(await tasks.history.read(TASK)).entries.map(({ write }) => write.outcome), await tasks.writes.open(), writer.sent.length], [['done'], { state: 'ok', writes: [] }, 1]);
});

test('a change that names a rule is asked in a folder whose main branch gives none, and the service of the rules is the one of the app', async () => {
  let asked = 0;
  const { tasks } = await wired({ during: () => { asked += 1; } });
  const { preview } = await tasks.writes.prepare({ ...MOVE, because: 'taking' });
  assert.deepEqual([(await tasks.writes.send(preview.id)).by, asked, (await tasks.automatic.read()).wasRead], ['press', 1, false]);
  assert.throws(() => tasks.writes.giveRules(() => {}), /twice/);
});

test('a change of a task of Jira goes to the program for Jira, which stops here because nobody gave the name of a key', async () => {
  const { tasks } = await wired();
  const answer = await tasks.writes.prepare({ kind: 'assignee', place: JIRA_PLACE, target: JIRA_TASK, with: { from: null, to: ME } });
  // On Windows the program for Jira is not started at all, and the app says so.
  const why = process.platform === 'win32' ? ['program-missing', 'not-on-windows'] : ['not-signed-in', 'no-key-name'];
  assert.deepEqual([answer.state, answer.reason, answer.detail], ['no', ...why]);
});

test('under the example nothing is written, also when it is opened while the question is there', async () => {
  const open = (given) => given.project.showExample(async () => []);
  const before = await wired();
  const { preview } = await before.tasks.writes.prepare(MOVE);
  await open(before.given);
  await assert.rejects(before.tasks.writes.send(preview.id), EXAMPLE);
  const s = await wired({ during: open });
  const other = await s.tasks.writes.prepare(MOVE);
  await assert.rejects(s.tasks.writes.send(other.preview.id), EXAMPLE);
  assert.deepEqual([before.writer.sent, s.writer.sent, await s.tasks.writes.open()], [[], [], { state: 'ok', writes: [] }]);
});

test('the commits of the app work with the programs of this computer, and not under the example', { skip: process.platform === 'win32' && 'not tried on Windows' }, async () => {
  const s = await wired();
  const git = (...args) => execFileSync('git', args, { cwd: s.home, encoding: 'utf8', env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid' } }).trim();
  git('init', '-q', '-b', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'first');
  const one = { project: s.home, branch: 'analysis/70', expected: null, base: git('rev-parse', 'main'), files: [{ path: 'a.md', text: 'x' }], message: 'm', author: { name: 'a', email: 'a@example.invalid' }, at: '2026-12-25T10:00:00Z' };
  await s.given.project.showExample(async () => []);
  await assert.rejects(s.adapters.gitObjects.commit(one), EXAMPLE);
  assert.equal(git('for-each-ref', '--format=%(refname)'), 'refs/heads/main');
  s.given.project.closeExample();
  assert.equal((await s.adapters.gitObjects.commit(one)).ok, true);
});
