/**
 * What git says about the configuration files of a repository, for lib/git-steps.mjs: their content in the working
 * tree, in the index, in a commit and in a stash, as object ids. Every question goes through lib/safe-git.mjs, so
 * nothing the project configured is started. A question that git does not answer throws: the caller then asks a person.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FILTERS, namedByProject, runGitWhole } from './safe-git.mjs';
import { toPosix } from './shell-tokens.mjs';

const GIT_TIMEOUT_MS = 2000;
/** Questions put to git for one command. Past it the answer is "cannot tell": a hook that times out stops nothing. */
const MOST_QUESTIONS = 24;

/** Git did not say, or the question has no answer: the caller asks a person. */
export class NoAnswer extends Error {}

const isName = (rev) => typeof rev === 'string' && rev !== '' && !rev.startsWith('-') && !/[\s\0]/.test(rev);

/**
 * @param {string} cwd an absolute directory of the repository
 * @param {string[]} files the configuration files, absolute
 */
export function layerFacts(cwd, files) {
  let asked = 0;
  const known = new Map();
  const once = (key, ask) => { if (!known.has(key)) known.set(key, ask()); return known.get(key); };
  /** `{ status, out }`; status -1 when git could not run or was too slow. */
  function git(args, input = '') {
    asked += 1;
    if (asked > MOST_QUESTIONS) throw new NoAnswer('too many questions');
    try {
      return { status: 0, out: runGitWhole(cwd, args, { input, timeoutMs: GIT_TIMEOUT_MS }).output.toString('utf8') };
    } catch (err) {
      return { status: Number.isInteger(err.status) ? err.status : -1, out: '' };
    }
  }
  const top = () => once('top', () => { const r = git(['rev-parse', '--show-toplevel']); return r.status === 0 && r.out.trim() ? toPosix(r.out.trim()) : null; });
  /** The configuration files this repository can hold, absolute. */
  const mine = () => once('mine', () => files.filter((f) => !path.posix.relative(top(), f).startsWith('../')));

  /** Object ids of `names` (`REV:path`, `:0:path`, `REV^{commit}`), null for each one missing. */
  function lookup(names) {
    if (!names.length) return [];
    const r = git(['cat-file', '--batch-check=%(objectname)'], `${names.join('\n')}\n`);
    const lines = r.out.split('\n').slice(0, names.length);
    if (r.status !== 0 || lines.length !== names.length) throw new NoAnswer('git cat-file failed');
    return lines.map((l) => (/^[0-9a-f]{40,64}$/.test(l) ? l : null));
  }
  const at = (prefix) => lookup(mine().map((f) => `${prefix}:${path.posix.relative(top(), f)}`));

  const facts = {
    top,
    mine,
    /** Does the commit, the tag or the stash `rev` exist? */
    exists: (rev) => isName(rev) && once(`exists ${rev}`, () => lookup([`${rev}^{commit}`])[0] !== null),
    /** What each file is in the commit `rev`, which must exist; null where it has none. */
    inCommit: (rev) => once(`commit ${rev}`, () => at(rev)),
    index: () => once('index', () => at(':0')),
    /** What git would store for each file as it is now; null when absent, '' for what is not a file. */
    work: () => once('work', () => {
      const kinds = mine().map((f) => { try { return fs.lstatSync(f).isFile() ? 'file' : 'other'; } catch { return null; } });
      const present = mine().filter((_, i) => kinds[i] === 'file');
      const r = present.length ? git(['hash-object', '--', ...present]) : { status: 0, out: '' };
      const ids = r.out.split('\n').filter(Boolean);
      if (r.status !== 0 || ids.length !== present.length) throw new NoAnswer('git hash-object failed');
      let k = 0;
      return kinds.map((kind) => (kind === 'file' ? ids[k++] : kind === null ? null : ''));
    }),
    /** Whether the project's ignore rules leave each file out. */
    ignored: () => once('ignored', () => {
      if (!mine().length) return [];
      const r = git(['check-ignore', '-z', '--stdin', '--no-index'], `${mine().join('\0')}\0`);
      if (r.status !== 0 && r.status !== 1) throw new NoAnswer('git check-ignore failed');
      const out = new Set(r.out.split('\0').filter(Boolean).map((f) => path.posix.resolve(cwd, toPosix(f))));
      return mine().map((f) => out.has(f));
    }),
    /** The directory that holds the branches and the stashes: one for a repository and all its worktrees. */
    common: () => once('common', () => { const r = git(['rev-parse', '--git-common-dir']); if (r.status !== 0) throw new NoAnswer('git rev-parse failed'); return path.resolve(cwd, r.out.trim()); }),
    /** The branch HEAD is on, or null. */
    branch: () => once('branch', () => { const r = git(['symbolic-ref', '--quiet', '--short', 'HEAD']); return r.status === 0 ? r.out.trim() : null; }),
    /**
     * Can the answers above differ from what the command would really put in place? They are asked with the project's
     * filters off and with objects and parents as recorded. A project that has a filter of its own, a replaced object
     * or a graft file gets no prediction.
     */
    unpredictable: () => once('unpredictable', () => {
      if (namedByProject(cwd, FILTERS)) return true;
      const replaced = git(['for-each-ref', '--count=1', 'refs/replace']);
      if (replaced.status !== 0 || replaced.out.trim() !== '') return true;
      return fs.existsSync(path.join(facts.common(), 'info', 'grafts'));
    }),
  };
  return facts;
}
