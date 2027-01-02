/**
 * The folder in which the agents work on a task: a worktree of the project (git-worktree), outside its folder, on a branch of
 * its own. The person's folder, index and branch are never touched.
 *
 *   analysis(project, key)       for the phases of an analysis, on `analysis-work/<key>`, at the last version or else at the main
 *                                branch. The versions are on `analysis/<key>`: that branch stays free, because a branch that is
 *                                open somewhere takes no version
 *   work(project, key, commit)   for the phases of the development, on `<key>`, the branch of the task
 *   analysisFolder(project, key) where the first one is or would be, without making it, or null when that cannot be said
 *
 * The first two answer `{ state: 'ready', folder, branch, commit, isNew }`, or `{ state: 'no', reason, folder? }`. `folder` is the real
 * path, with links followed and the capitals of the disk, so that one folder has one name (interface 3.9).
 *
 *   folder-taken    something is there that is not this folder        branch-taken    somebody else has a branch with that name
 *   folder-changed  it has something that is nowhere else, and that a newer version would replace        apart  its branch has something that no other has
 *   folder-gone, no-repository, no-commit, no-git, git-silent, git-refused    the project cannot be read
 *
 * Nothing is overwritten and nothing is forced. **No hook and no filter of the project runs**: git makes the folder empty, and
 * the files are written by a repository of our own (computer/tasks/git-own.mjs), which has no settings. So a file that the
 * project keeps with such a filter, as Git LFS does, is what the commit has, its pointer; and a submodule is an empty folder.
 */
import { createHash } from 'node:crypto';
import { access, mkdir, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { PRODUCT } from '../../core/identity.mjs';
import { folderOf } from '../../core/tasks/analysis.mjs';
import { createBranchWork } from '../tasks/analysis-branch.mjs';
import { isGone } from '../tasks/folder-identity.mjs';

/** A large project takes long to write. */
const WRITE_MS = 5 * 60_000;
const keyIn = (key) => folderOf(key).split('/').at(-1);
/** The branch of each kind, with the key as a part of its own, which is how the branch of a task is recognised. */
export const workBranchOf = Object.freeze({ analysis: (key) => `analysis-work/${keyIn(key)}`, work: (key) => keyIn(key) });

/** A reason to stop, which is an answer and not a failure of the app. */
class Stop extends Error { constructor(reason, folder) { super(reason); this.answer = { state: 'no', reason, ...(folder ? { folder } : {}) }; } }
const stop = (reason, folder) => { throw new Stop(reason, folder); };
/** The name of a project, and a mark of where it is, for two with one name. `common` is the folder of git. */
function projectNameOf(common) {
  const name = path.basename(path.basename(common) === '.git' ? path.dirname(common) : common).replace(/[^\p{L}\p{N}._-]/gu, '-');
  return `${name}-${createHash('sha256').update(common).digest('hex').slice(0, 8)}`;
}

/** Where a reason to stop says nothing that is needed. Any other error goes on. */
const orNull = (error) => { if (error instanceof Stop) return null; throw error; };

const isEmpty = (folder) => readdir(folder).then((names) => names.length === 0, ({ code }) => code === 'ENOENT');

/** `git worktree list --porcelain`: a paragraph for each, `worktree <path>`, `HEAD <commit>`, `branch <ref>`. */
const listed = (text) => text.split('\n\n').filter(Boolean).map((one) => Object.fromEntries(one.split('\n').map((line) => [line.split(' ')[0], line.slice(line.indexOf(' ') + 1)])));

/** The real path, also of a folder that is not there any more. */
async function realOf(folder) {
  try { return await realpath(folder); } catch { return path.join(await realpath(path.dirname(folder)).catch(() => path.dirname(folder)), path.basename(folder)); }
}

/** What our repository needs to write the files of a worktree, and to keep the list that git has of them. */
async function writerFor({ own, asked }, top) {
  const { trouble, stdout } = await asked(top, ['rev-parse', '--absolute-git-dir']);
  if (trouble) stop(trouble);
  const env = { GIT_WORK_TREE: top, GIT_INDEX_FILE: path.join(stdout, 'index') };
  return (...args) => own(['-C', top, ...args], { env, timeoutMs: WRITE_MS });
}

/** Every file of `commit`, in a folder that has none. */
async function fill(write, commit, top) {
  for (const args of [['read-tree', commit], ['checkout-index', '--all', '--index', '--quiet']]) if ((await write(...args)).code !== 0) stop('git-refused', top);
}

/**
 * From one commit to a later one. A file that says already what the later one says is taken as it is: that is the document
 * that the agents wrote, once it was saved as a version. Any other change that is in the way stops it, and git then changes nothing.
 */
async function bringTo(write, { top, from, to }) {
  await write('update-index', '-q', '--refresh');
  const { code, stdout } = await write('diff-tree', '-r', '-z', '--no-renames', from, to);
  if (code !== 0) stop('git-refused', top);
  const fields = stdout.split('\0').filter(Boolean);
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [, mode, , id] = fields[i].split(' ');
    const name = fields[i + 1];
    if (!mode.startsWith('100')) continue;
    const there = await write('hash-object', '--no-filters', '--', name);
    if (there.code === 0 && there.stdout.trim() === id) await write('update-index', '--add', '--cacheinfo', `${mode},${id},${name}`);
  }
  if ((await write('read-tree', '-m', '-u', from, to)).code !== 0) stop('folder-changed', top);
}

async function make(tools, { top, branch, commit, isListed }) {
  const { theirs } = tools;
  await mkdir(path.dirname(top), { recursive: true });
  if (!await isEmpty(top)) stop('folder-taken', top);
  // `--force` only for a folder that git knows and that is gone: its branch is the one that was made here.
  const how = isListed ? ['--force', top, branch] : ['--no-track', '-b', branch, top, commit];
  if ((await theirs(['worktree', 'add', '--no-checkout', ...how])).code !== 0) stop('git-refused', top);
}

/** Only forward, or away from a commit that another branch has too. */
async function isSafeToLeave({ own, askTheirs }, { from, to, ref }) {
  if ((await own(['merge-base', '--is-ancestor', from, to])).code === 0) return true;
  return (await askTheirs(['for-each-ref', '--contains', from, '--format=%(refname)'])).split('\n').some((name) => name && name !== ref);
}

async function opened(tools, asked, { top, branch, commit }) {
  const { theirs, askTheirs } = tools;
  const ref = `refs/heads/${branch}`;
  const all = listed(await askTheirs(['worktree', 'list', '--porcelain']));
  const places = await Promise.all(all.map(({ worktree }) => realOf(worktree)));
  const mine = all[places.indexOf(top)];
  if (mine && mine.branch !== ref) stop('folder-taken', top);
  const at = (await theirs(['rev-parse', '--verify', '-q', `${ref}^{commit}`])).stdout.trim() || null;
  if (!mine && at !== null) stop((await isEmpty(top)) ? 'branch-taken' : 'folder-taken', top);
  const isNew = !mine || await isGone(top);
  if (isNew) await make(tools, { top, branch, commit, isListed: Boolean(mine) });
  const write = await writerFor({ own: tools.own, asked }, top);
  const from = at ?? commit;
  if (isNew) await fill(write, from, top);
  if (from !== commit) {
    if (!await isSafeToLeave(tools, { from, to: commit, ref })) stop('apart', top);
    // Before any file is written: a branch that then stays behind would show all of them as changed.
    await tools.mayRun(['update-ref']);
    await bringTo(write, { top, from, to: commit });
    if ((await theirs(['update-ref', '--no-deref', ref, commit, from])).code !== 0) stop('git-refused', top);
  }
  return { isNew };
}

export function createWorktrees(given, { startProgram } = {}) {
  const { git, asked, known, read, forget } = createBranchWork(given, { startProgram });

  /** Where the folder of a task is, or would be. */
  async function placeOf(project, kind, key) {
    if (await isGone(project)) stop('folder-gone');
    const { trouble, stdout } = await asked(project, ['rev-parse', '--show-prefix', '--path-format=absolute', '--git-common-dir']);
    if (trouble) stop(trouble);
    const [prefix, common] = stdout.split('\n');
    const real = await realpath(common);
    const { home } = await given.workbench.describe({ project });
    const top = await realOf(path.join(home, `${PRODUCT.command}-work`, projectNameOf(real), kind, keyIn(key)));
    return { prefix, top, folder: path.resolve(top, prefix) };
  }

  async function open(project, kind, key, commitOf) {
    try {
      const { top, prefix, folder } = await placeOf(project, kind, key);
      const branch = workBranchOf[kind](key);
      const commit = await commitOf();
      const done = await git.inOwn(project, (tools) => opened(tools, asked, { top, branch, commit }));
      if (done.ok === false) stop(done.detail, top);
      if (prefix) await mkdir(folder, { recursive: true });
      await access(folder);
      return { state: 'ready', folder: await realpath(folder), branch, commit, isNew: done.isNew };
    } catch (error) {
      if (error instanceof Stop) return error.answer;
      throw error;
    }
  }

  /** The commit that the last version of the analysis is on, or the main branch as git has it here. */
  async function lastVersion(project, key) {
    forget();
    const found = await known(project);
    if (found.state !== 'ok') stop(found.state);
    const { state, relation, here = null, there = null } = await read(project, key);
    if (!['found', 'absent'].includes(state)) stop(state);
    if (relation === 'apart') stop('apart');
    return (relation === 'behind' ? there : here ?? there) ?? found.main ?? stop(found.hasRemote ? 'no-main-branch' : 'no-commit');
  }

  // `analysis` and `work` make a folder and a branch: under the example they are refused, whoever asks.
  return Object.freeze({
    analysis: (...one) => given.project.changing((project, key) => open(project, 'analysis', key, () => lastVersion(project, key)))(...one),
    analysisFolder: (project, key) => placeOf(project, 'analysis', key).then(({ folder }) => folder, orNull),
    work: (...one) => given.project.changing((project, key, commit) => open(project, 'work', key, async () => commit))(...one),
  });
}
