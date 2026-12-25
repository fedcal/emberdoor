/** Real projects and git worktrees for the tests of lib/task-trace.mjs. No network. The folders go when the file that uses them ends. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

import { execFileSync } from './bounded-spawn.mjs';
import { HANDOFF } from './task-contract-fixtures.mjs';

const made = [];
after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }); });

export const tempDir = (label) => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-trace-${label}-`)));
  made.push(dir);
  return dir;
};
const HOME = tempDir('home');
export const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))), HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME };
export const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
export const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
export const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** A project with Emberdoor, and the analyses of `keys` committed on its main branch. */
export function project({ keys = ['PRE-70', 'PRE-71'], state = '.emberdoor' } = {}) {
  const root = tempDir('project');
  git(root, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['maintenance.auto', 'false'], ['core.autocrlf', 'false']]) git(root, 'config', k, v);
  put(path.join(root, 'README.md'), 'x\n');
  put(path.join(root, '.gitignore'), `${state}/blackboard/\n${state}/metrics/\n`);
  if (state) put(path.join(root, state, 'config.json'), '{}\n');
  for (const key of keys) put(path.join(root, 'docs', 'tasks', key, 'analysis.md'), '# Analysis\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'start');
  return root;
}
export function worktree(root, branch, ...rest) {
  const dir = path.join(tempDir('tree'), 'work tree');
  git(root, 'worktree', 'add', '-q', ...(branch ? ['-b', branch] : ['--detach']), dir, ...rest);
  return dir;
}
export const without = (doc, ...keys) => Object.fromEntries(Object.entries(doc).filter(([k]) => !keys.includes(k)));
export const WORK = without(HANDOFF, 'schema', 'task', 'round');
export const placeIn = (root, key, state = '.emberdoor') => path.join(root, state, 'blackboard', 'tasks', key);
