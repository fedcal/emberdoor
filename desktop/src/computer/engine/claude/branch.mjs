/**
 * What the branch of a phase holds now: its commit and every file, new ones too. It is compared before and after a run
 * (interface 3.5), so it is read from the bytes on the disk and not asked of `git status`: that command starts the filters
 * that the configuration of the project names, and believes a file that was marked as never changing.
 *
 * Not seen: a file that git is told to ignore, and what changes inside a repository in the repository, of which only the
 * commit that is recorded here is known.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readlink } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { gitReaderOf } from '../../tasks/git-reader.mjs';

/** Files that are read at the same time. */
const AT_ONCE = 32;
const REPOSITORY = '160000';
const TIMEOUT_MS = 20_000;

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/** What is at a path: the kind, whether it can be run, and a digest; null when nothing is. A link is itself, never what it leads to. */
async function digestOf(file) {
  let found;
  try { found = await lstat(file); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null; throw error; }
  if (found.isSymbolicLink()) return `link ${sha256(await readlink(file))}`;
  if (!found.isFile()) return 'folder';
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return `${found.mode & 0o111 ? 'program' : 'file'} ${hash.digest('hex')}`;
}

async function digestsOf(folder, names) {
  const all = [];
  for (let i = 0; i < names.length; i += AT_ONCE) all.push(...await Promise.all(names.slice(i, i + AT_ONCE).map(async (name) => [name, await digestOf(path.join(folder, name))])));
  return all;
}

export function createBranch({ describe }) {
  /** `(...args) => what git printed`. It fails when git is missing, fails, or says more than is looked at: nobody then knows. */
  async function gitIn(folder) {
    const read = await gitReaderOf(folder, describe);
    if (read === null) throw new Error('git is not on this computer');
    const git = read(['-C', folder], { timeoutMs: TIMEOUT_MS });
    const printed = async (...args) => {
      const { code, stdout } = await git(...args);
      if (code !== 0) throw new Error('git could not read the branch');
      return stdout;
    };
    return printed;
  }
  const listOf = (text) => text.split('\0').filter(Boolean);

  return Object.freeze({
    /** `{ head, commit, files }`: which branch, its commit, and `[path, digest]` for each file, in order of name. */
    async stateOf(folder) {
      const git = await gitIn(folder);
      const [heads, known, fresh] = await Promise.all([git('rev-parse', 'HEAD', '--symbolic-full-name', 'HEAD'), git('ls-files', '-s', '-z'), git('ls-files', '-o', '--exclude-standard', '-z')]);
      const [commit, head] = heads.trim().split('\n');
      const rows = listOf(known).map((row) => { const [about, name] = [row.slice(0, row.indexOf('\t')), row.slice(row.indexOf('\t') + 1)]; return { name, mode: about.split(' ')[0], id: about.split(' ')[1] }; });
      const inside = rows.filter(({ mode }) => mode === REPOSITORY).map(({ name, id }) => [name, `repository ${id}`]);
      const names = [...new Set([...rows.filter(({ mode }) => mode !== REPOSITORY).map(({ name }) => name), ...listOf(fresh)])];
      const files = [...inside, ...await digestsOf(folder, names)].filter(([, digest]) => digest !== null);
      return { head, commit, files: files.toSorted(([one], [other]) => (one < other ? -1 : 1)) };
    },
    /** Which content a commit has at each of these paths: `[id or null]`. */
    async contentsAt(folder, commit, names) {
      const git = await gitIn(folder);
      return Promise.all(names.map(async (name) => /^\d+ blob ([0-9a-f]+)\t/.exec(await git('--literal-pathspecs', 'ls-tree', '-z', '--full-tree', commit, '--', name))?.[1] ?? null));
    },
    /** What every checkout of one repository has in common, to tell projects apart: its git folder. It can be anywhere. */
    homeOf: async (folder) => (await (await gitIn(folder))('rev-parse', '--path-format=absolute', '--git-common-dir')).trim(),
    /** The main checkout of the repository, where what is kept of a task is. It is `folder` itself when that is the main one. */
    async mainOf(folder) {
      const common = (await (await gitIn(folder))('rev-parse', '--path-format=absolute', '--git-common-dir')).trim();
      return path.basename(common) === '.git' ? path.dirname(common) : folder;
    },
  });
}
