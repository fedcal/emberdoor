/**
 * What is known of the folder of an order before anybody is asked: whose worktree it is, on which branch and commit, and
 * whether the project has its gates on there. Read with the safe reader of git; nothing of the project runs.
 */
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { exemptIn, gatesFrom, worstOf } from '../../core/engine/gates.mjs';
import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { gitReaderOf } from '../tasks/git-reader.mjs';

const FILES = Object.freeze({ config: 'config.json', overrides: 'overrides.json' });
const LARGEST = 1024 * 1024;
const isMissing = ({ code }) => ['ENOENT', 'ENOTDIR'].includes(code);
/** Stands for a file that is there and cannot be read: it is no JSON. */
const UNREADABLE = '';

/** The folders from the top of the worktree to the one of the order, each of which can have settings: `['', 'apps', 'apps/shop']`. */
const levelsOf = (top, folder) => { const parts = path.relative(top, folder).split(path.sep).filter(Boolean); return ['', ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))]; };

/** `there(folder)`: whether it is there. `text(file)`: what is in it, null when it is not there. */
async function settingsIn(levels, { there, text }) {
  const all = levels.flatMap((level) => [PRODUCT, FORMER].map(({ folder }) => path.posix.join(level, folder)));
  const isThere = await Promise.all(all.map(there));
  return Promise.all(all.filter((_, i) => isThere[i]).map(async (folder) => Object.fromEntries(await Promise.all(Object.entries(FILES).map(async ([name, file]) => [name, await text(`${folder}/${file}`)])))));
}

const onDisk = (top) => ({
  there: (folder) => lstat(path.join(top, folder)).then(() => true, (error) => { if (isMissing(error)) return false; throw error; }),
  async text(name) {
    const file = path.join(top, name);
    try {
      const about = await lstat(file);
      return about.isFile() && about.size <= LARGEST ? await readFile(file, 'utf8') : UNREADABLE;
    } catch (error) { if (isMissing(error)) return null; throw error; }
  },
});

const atCommit = (git, commit) => {
  const kindOf = async (name) => {
    const { code, stdout } = await git('--literal-pathspecs', 'ls-tree', '-z', '--full-tree', commit, '--', name);
    if (code !== 0) throw new Error('git could not read the commit');
    return stdout === '' ? null : stdout.split(' ')[1];
  };
  return {
    there: async (folder) => await kindOf(folder) !== null,
    async text(name) {
      if (await kindOf(name) === null) return null;
      const { code, stdout } = await git('cat-file', 'blob', `${commit}:${name}`);
      return code === 0 ? stdout : UNREADABLE;
    },
  };
};

export function createPlace({ describe, now = Date.now }) {
  async function gitIn(folder) {
    const read = await gitReaderOf(folder, describe);
    if (read === null) throw new Error('git is not on this computer');
    return read(['-C', folder]);
  }
  return Object.freeze({
    /**
     * `{ isWorktree, top, main, branch, commit }`, or null when the folder is in no repository. `isWorktree` is false for the
     * main checkout, where the person works. `branch` is null when none is checked out.
     */
    async placeOf(folder) {
      const real = await realpath(folder).catch((error) => { if (isMissing(error)) return null; throw error; });
      if (real === null) return null;
      const git = await gitIn(real);
      const where = await git('rev-parse', '--path-format=absolute', '--show-toplevel', '--absolute-git-dir', '--git-common-dir');
      if (where.reason) throw new Error('git did not answer');
      if (where.code !== 0) return null;
      const [top, own, common] = where.stdout.trim().split('\n').map((one) => path.resolve(one));
      const [commit, head] = (await git('rev-parse', 'HEAD', '--symbolic-full-name', 'HEAD')).stdout.trim().split('\n');
      return Object.freeze({
        isWorktree: own !== common, top, main: path.basename(common) === '.git' ? path.dirname(common) : common,
        branch: head?.startsWith('refs/heads/') ? head.slice('refs/heads/'.length) : null, commit,
      });
    },
    /**
     * `{ state, exempt }` of core/engine/gates.mjs. `state` is the worse of what the commit says and what is on the disk, because
     * the gates read the disk, and `exempt` has the tools that either of the two lets through.
     */
    async gatesAt(folder, { top, commit }) {
      const git = await gitIn(top);
      const levels = levelsOf(top, await realpath(folder));
      const today = new Date(now()).toISOString().slice(0, 10);
      const both = await Promise.all([atCommit(git, commit), onDisk(top)].map((source) => settingsIn(levels, source)));
      return Object.freeze({ state: worstOf(both.map((folders) => gatesFrom(folders, today))), exempt: [...new Set(both.flatMap(exemptIn))] });
    },
  });
}
