/** Projects with a remote, for the tests of the files of the tasks. Everything is under one temporary folder, which goes away at the end. */
import { after } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as disk from '../src/computer/files.mjs';
import { run } from '../src/computer/run.mjs';
import { createMainBranchFile } from '../src/computer/tasks/main-branch-file.mjs';
import { createWorkbench } from '../src/computer/workbench.mjs';
import { PRODUCT } from '../src/core/identity.mjs';

export const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'task-files-')));
after(() => rm(root, { recursive: true, force: true }));
export const HOME = path.join(root, 'home');
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_|^SHELL$/i.test(key))), HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME };
await mkdir(HOME);
// The empty helper takes away the one of this computer: no test asks for the sign-in of a person.
await writeFile(path.join(HOME, '.gitconfig'), '[user]\n\tname = Test\n\temail = test@example.invalid\n[init]\n\tdefaultBranch = main\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n[core]\n\tautocrlf = false\n[protocol "file"]\n\tallow = always\n[credential]\n\thelper =\n');
export const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

let count = 0;
export const place = (name) => path.join(root, `${name}-${count += 1}`);
/** Files under a folder: a text, or `{ leadsTo }`. */
export async function put(folder, files) {
  for (const [name, what] of Object.entries(files)) {
    const file = path.join(folder, name);
    await mkdir(path.dirname(file), { recursive: true });
    await (what.leadsTo ? symlink(what.leadsTo, file) : writeFile(file, what));
  }
}
export const commit = async (folder, files, message = 'one') => { await put(folder, files); git(folder, 'add', '-A'); git(folder, 'commit', '-q', '-m', message); };

/** A remote whose main branch has these files, the clone of a person, and the folder of somebody else who can send to it. */
export async function group(files, { init = [], clone = [] } = {}) {
  const [theirs, remote, project] = [place('theirs'), place('remote'), place('project')];
  await mkdir(theirs);
  git(theirs, 'init', '-q', ...init);
  await commit(theirs, { 'readme.md': 'x\n', ...files });
  git(root, 'clone', '-q', '--bare', theirs, remote);
  git(root, 'clone', '-q', ...clone, clone.length > 0 ? pathToFileURL(remote).href : remote, project);
  git(theirs, 'remote', 'add', 'origin', remote);
  return { theirs, remote, project };
}
export const inState = (name) => `${PRODUCT.folder}/${name}`;

export const described = createWorkbench({ env: ENV, platform: process.platform, home: HOME, files: disk, run });
/** Where the copies are made, so that a test can see that none is left. */
export const COPIES = path.join(root, 'copies');
await mkdir(COPIES);
/** The reader as the app makes it, but for remotes that are folders. `run` starts git, and the rest of the first list replaces what is known of the computer. */
export const readerWith = ({ run: startProgram, ...change } = {}, options = {}) => createMainBranchFile(
  { workbench: { describe: async (given) => ({ ...await described.describe(given), ...change }) }, env: ENV },
  { protocols: 'file', temporary: COPIES, startProgram, ...options },
);
