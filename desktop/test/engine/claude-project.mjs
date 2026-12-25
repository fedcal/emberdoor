/** A real repository with a task, the worktree of the task, and the real program of the plugin that reads the handoffs. No network. */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as files from '../../src/computer/files.mjs';
import { createBranch } from '../../src/computer/engine/claude/branch.mjs';
import { createResults } from '../../src/computer/engine/claude/results.mjs';
import { createTrace } from '../../src/computer/engine/claude/trace.mjs';
import { HERE, inKernel } from '../repository.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const KERNEL = path.resolve(fileURLToPath(inKernel('')));
export const STATE = HERE.folder;
export const RUN = '5f7f3a52-9f0f-4a44-8a7b-0c4d2f6f1b11';
export const EARLIER = '1c9a5a5e-3a3c-4f0e-9f57-2f8f5d6c7b22';
export const TASK = 'jira:example.atlassian.net/PRE#PRE-70';
export const DOCUMENT = 'docs/tasks/PRE-70/analysis.md';
/** An analysis with all its parts. */
export const WHOLE = whole();

export async function put(file, text) { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, text); }

/** A project with a task, the worktree of the task, and what reads them. */
export async function createProject(t) {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-results-')));
  t.after(() => rm(home, { recursive: true, force: true, maxRetries: 5 }));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name))), HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home };
  const [main, folder] = [path.join(home, 'orders'), path.join(home, 'orders pre-70')];
  const git = (at, ...args) => execFileSync('git', args, { cwd: at, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  await mkdir(main);
  git(main, 'init', '-q', '-b', 'main');
  for (const [name, value] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['maintenance.auto', 'false'], ['core.autocrlf', 'false']]) git(main, 'config', name, value);
  await put(path.join(main, '.gitignore'), `${STATE}/blackboard/\n${STATE}/metrics/\nignored/\n`);
  await put(path.join(main, STATE, 'config.json'), '{}\n');
  await put(path.join(main, DOCUMENT), '# Analysis\n');
  await put(path.join(main, 'src', 'a.txt'), 'one\n');
  git(main, 'add', '-A');
  git(main, 'commit', '-q', '-m', 'start');
  git(main, 'worktree', 'add', '-q', '-b', 'PRE-70', folder);
  const list = [{ id: `${HERE.plugin}@${HERE.marketplace}`, version: '0.3.6', scope: 'user', enabled: true, installPath: KERNEL }];
  const run = async (_program, args) => ({ code: 0, reason: null, stdout: args[0] === '--version' ? process.versions.node : JSON.stringify(list) });
  const machine = { env, searchPath: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH}`, platform: process.platform, home, run, pluginsDirectory: path.dirname(KERNEL), files: { ...files, isFile: async (file) => (path.basename(file).startsWith('claude') ? true : files.isFile(file)) } };
  const describe = async () => machine;
  const branch = createBranch({ describe });
  const readerFor = createTrace({ describe, mainOf: branch.mainOf });
  const place = path.join(main, STATE, 'blackboard', 'tasks', 'PRE-70');
  return {
    home, main, folder, place, describe, readerFor, git: (...args) => git(folder, ...args), put: (name, text) => put(path.join(folder, name), text),
    results: createResults({ branch, readerFor }), branch,
    order: (phase) => ({ taskId: TASK, phase, folder, team: [], materials: [], approval: null, resume: null, limitUsd: null }),
    hand: (number, more = {}) => put(path.join(place, `000${number}.json`), JSON.stringify({ schema: 'handoff.v3', producedBy: 'emberdoor-dev:spring-engineer', to: ['next'], wave: 'one', status: 'complete', artifacts: [{ path: 'src/a.txt' }], summary: 'Done.', task: 'PRE-70', run: RUN, ...more })),
    commit: (text) => { git(folder, 'add', '-A'); git(folder, 'commit', '-q', '-m', text); },
  };
}
