/**
 * The record's branch, written with git plumbing: no checkout, no merge, no force.
 *
 *   openRecord({ git, remote, repository }) -> {
 *     remoteState()             { status, tip, head }        what the remote has now; tip null: no record yet
 *     refresh(now)              { status, reason, tip, rewritten }
 *     lastSeen()                { tip, fetchedAt }           without the network
 *     unfit()                   null | why nothing is read from this clone
 *     files(tip)                Map(path -> { mode, bytes })
 *     branchTip(name)           { status, reason, commit }   the last pushed commit of a branch, fetched; null: not pushed
 *     fileAt(commit, path)      Buffer | null
 *     fetchHead()               { status, reason, commit }   the tip of the default branch
 *     mainLine(commit)          { commits, complete }        it and its first parents, the newest first
 *     commit(tip, files)        the id of a commit that adds `files` on top of `tip`
 *     push(commit)              pushed | moved | denied | unknown
 *     history(tip)              { complete, problems }       what no file can show: an edit, a removal, a merge
 *   }
 *
 * `repository` (lib/repository.mjs) is the one that the delivery file names. Nothing is read from a remote, and nothing
 * written to it, unless every address of it is that repository: the name of a remote says nothing about what it is.
 *
 * Two runs that push at once: one is refused by git, reads again and computes again (lib/reconcile.mjs).
 * Nothing is ever merged, because git joins two equal additions of one step and hides the double.
 * The last tip seen is kept in this clone, so a branch that was rewritten or removed is found.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { MAX_FILES } from './record-format.mjs';

export const RECORD_BRANCH = 'emberdoor/delivery';
const BRANCH_REF = `refs/heads/${RECORD_BRANCH}`;
const SEEN_REF = 'refs/emberdoor/delivery';
const STAMP = 'emberdoor-delivery-fetched.json';
/** Impersonal on purpose: the record holds no name and no address. */
const IDENTITY = { GIT_AUTHOR_NAME: 'emberdoor-delivery', GIT_COMMITTER_NAME: 'emberdoor-delivery', GIT_AUTHOR_EMAIL: '', GIT_COMMITTER_EMAIL: '' };

const REMOTE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
export const isRemoteName = (v) => typeof v === 'string' && REMOTE.test(v);

const text = (r) => r.out.toString('utf8').trim();
const words = (buffer) => buffer.toString('utf8').split('\0').filter(Boolean);
function must(r, what) {
  if (!r.ok) throw new Error(`git could not ${what}`);
  return r;
}

/** The folder every worktree of this clone shares. */
const commonDir = (git) => text(must(git(['rev-parse', '--path-format=absolute', '--git-common-dir']), 'find the repository'));

/** The files of a tree, in one `cat-file --batch`. */
function readFiles(git, tip) {
  const entries = words(must(git(['ls-tree', '-r', '-z', '--full-tree', tip]), 'list the record').out).map((line) => {
    const tab = line.indexOf('\t');
    const [mode, , oid] = line.slice(0, tab).split(' ');
    return { mode, oid, path: line.slice(tab + 1) };
  });
  if (entries.length > MAX_FILES) throw new Error(`the record has more than ${MAX_FILES} files, and no version reads such a record: nothing was measured`);
  const out = must(git(['cat-file', '--batch'], { input: entries.map((e) => `${e.oid}\n`).join('') }), 'read the record').out;
  const files = new Map();
  let at = 0;
  for (const e of entries) {
    const eol = out.indexOf(10, at);
    const size = Number(out.subarray(at, eol).toString('latin1').split(' ')[2]);
    if (!Number.isSafeInteger(size)) throw new Error('git could not read a file of the record');
    files.set(e.path, { mode: e.mode, bytes: out.subarray(eol + 1, eol + 1 + size) });
    at = eol + 1 + size + 1;
  }
  return files;
}

function makeCommit(git, tip, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-delivery-'));
  const env = { GIT_INDEX_FILE: path.join(dir, 'index') };
  try {
    if (tip) must(git(['read-tree', tip], { env }), 'read the record');
    // One process for all of them: the first look at a subject can bring hundreds of results.
    const stored = files.map((f, i) => { const at = path.join(dir, `${i}.json`); fs.writeFileSync(at, f.bytes); return at; });
    const ids = text(must(git(['hash-object', '-w', '--no-filters', '--stdin-paths'], { input: `${stored.join('\n')}\n` }), 'store the files')).split('\n');
    if (ids.length !== files.length) throw new Error('git did not store every file of the record');
    const lines = files.map((f, i) => `100644 ${ids[i]}\t${f.path}\0`);
    must(git(['update-index', '-z', '--add', '--index-info'], { env, input: lines.join('') }), 'add a step');
    const tree = text(must(git(['write-tree'], { env }), 'write the record'));
    const message = `record: ${files.length} file${files.length === 1 ? '' : 's'}\n`;
    return text(must(git(['commit-tree', tree, ...(tip ? ['-p', tip] : [])], { env: IDENTITY, input: message }), 'write the record'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Does git read objects of this clone from another folder? The file `alternates` names one (`git clone --reference`,
 * `--shared`), or the store or a part of it is a link. git does not compare an object with its name when it reads it,
 * and here nobody can say who writes to that folder.
 */
function borrows(git) {
  const dir = git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (!dir.ok) return false; // no repository: every other question says so
  const objects = path.join(text(dir), 'objects');
  return fs.lstatSync(objects).isSymbolicLink() || fs.readdirSync(objects, { withFileTypes: true }).some((e) => e.isSymbolicLink())
    || Boolean(fs.lstatSync(path.join(objects, 'info', 'alternates'), { throwIfNoEntry: false }));
}
const BORROWS = 'this clone borrows objects from another folder: .git/objects/info/alternates names one, or a part of .git/objects is a link. git does not check what is in there, so nothing was read. Make a new clone from your platform, without --reference and without --shared';

/** The commits at which a shallow clone ends. */
export function shallowAt(git) {
  const file = path.join(commonDir(git), 'shallow');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean) : [];
}

function readMainLine(git, commit) {
  const commits = text(must(git(['rev-list', '--first-parent', commit]), 'read the history')).split('\n');
  return { commits, complete: !shallowAt(git).includes(commits.at(-1)) };
}

/** What the history itself shows: every commit may only add files, on top of one parent. */
function readHistory(git, tip) {
  const commits = text(must(git(['rev-list', '--parents', tip]), 'read the history')).split('\n').map((l) => l.split(' '));
  const cut = shallowAt(git);
  const problems = commits.filter((c) => c.length > 2).map(([id]) => ({ path: `commit ${id}`, message: 'a merge: the record has one line of history' }));
  const out = must(git(['diff-tree', '--stdin', '-r', '--root', '--no-renames', '--name-status', '-z'], { input: commits.map(([id]) => `${id}\n`).join('') }), 'read the history').out;
  let commit = null;
  const parts = words(out);
  for (let i = 0; i < parts.length; i += 1) {
    if (/^[a-f0-9]{40,64}$/.test(parts[i])) { commit = parts[i]; continue; }
    const file = parts[i += 1];
    if (parts[i - 1] !== 'A') problems.push({ path: file, message: `changed or removed after it was written, by commit ${commit}` });
  }
  return { complete: !commits.some(([id]) => cut.includes(id)), problems };
}

/** Another run was faster. Any other refusal is a rule or a missing permission, and trying again is no use. */
const MOVED = /\[rejected\]|lock ref|already exists|failed to update ref/;
function pushCommit(online, commit) {
  const r = online('push', ['--porcelain', '--no-follow-tags', '--no-signed'], [`${commit}:${BRANCH_REF}`]);
  if (r.ok) return 'pushed';
  const line = r.out.toString('utf8').split('\n').find((l) => l.startsWith('!'));
  // No line about the branch: the remote was not reached, or the answer was lost after it was applied.
  if (!line) return 'unknown';
  return MOVED.test(line) ? 'moved' : 'denied';
}

/** Why git was not started for the remote, and what a person can do. No address is ever shown. */
const REFUSED = {
  settings: ({ names }) => `the files of this repository hold git settings that are not among the ones known to do no harm: ${names.join(', ')}. A setting can start a program or send git somewhere else, so git was not started for the remote. "git config --show-origin --name-only --list" shows where they are: take them out of the repository, or set them for your own account with "git config --global"`,
  address: (_, remote, { name }) => `the remote "${remote}" is not ${name}, which the delivery file names, or its address is not an https or ssh one. The record and the delivery file are read from there and from nowhere else, so nothing was read`,
  unread: (_, remote) => `git could not say which settings this repository has, or which address the remote "${remote}" has`,
};
const NO_REPOSITORY = 'the delivery file of this clone cannot be read, or names no repository on a code platform, so nobody can say where the record is: run emberdoor delivery check';

export function openRecord({ git, remote = 'origin', repository = null }) {
  if (!isRemoteName(remote)) throw new Error('that is not the name of a remote');
  const seen = () => { const r = git(['rev-parse', '--verify', '--quiet', SEEN_REF]); return r.ok ? text(r) : null; };
  const stamp = () => path.join(commonDir(git), STAMP);
  const has = (commit) => git(['cat-file', '-e', `${commit}^{commit}`]).ok;
  const unreachable = { status: 'could-not-measure', reason: `the remote "${remote}" could not be read` };
  /** Every way to the remote is this one: the settings and the address are asked for before each call. */
  const online = (command, options, refs) => git.remote({ command, options, remote, refs }, repository);
  const bring = (ref) => online('fetch', ['--no-tags', '--no-write-fetch-head', '--refmap='], [ref]).ok;

  const unfit = () => (borrows(git) ? BORROWS : null);

  function remoteState() {
    if (!repository) return { status: 'could-not-measure', reason: NO_REPOSITORY };
    const why = unfit();
    if (why) return { status: 'could-not-measure', reason: why };
    const r = online('ls-remote', [], ['HEAD', BRANCH_REF]);
    if (r.refused) return { status: 'could-not-measure', reason: REFUSED[r.refused.code](r.refused, remote, repository) };
    if (!r.ok) return unreachable;
    const refs = Object.fromEntries(text(r).split('\n').filter(Boolean).map((l) => l.split('\t').reverse()));
    return { status: 'ok', tip: refs[BRANCH_REF] ?? null, head: refs.HEAD ?? null };
  }

  return {
    remoteState,
    unfit,
    refresh(now) {
      const state = remoteState();
      if (state.status !== 'ok') return state;
      const before = seen();
      if (state.tip && !has(state.tip) && !(bring(BRANCH_REF) && has(state.tip))) return unreachable;
      const rewritten = Boolean(before) && before !== state.tip && !(state.tip && git(['merge-base', '--is-ancestor', before, state.tip]).ok);
      // The last tip seen is not moved over a rewrite, so every later run still finds it.
      if (!rewritten && state.tip) git(['update-ref', SEEN_REF, state.tip]);
      if (!rewritten) fs.writeFileSync(stamp(), `${JSON.stringify({ at: now })}\n`);
      return { status: 'ok', tip: state.tip, rewritten };
    },
    lastSeen() {
      let fetchedAt = null;
      try { fetchedAt = JSON.parse(fs.readFileSync(stamp(), 'utf8')).at ?? null; } catch { /* never fetched, or the note was removed */ }
      return { tip: seen(), fetchedAt: typeof fetchedAt === 'string' ? fetchedAt : null };
    },
    files: (tip) => (tip ? readFiles(git, tip) : new Map()),
    fetchHead() {
      const state = remoteState();
      if (state.status !== 'ok') return state;
      if (!state.head) return { status: 'could-not-measure', reason: 'the remote has no default branch' };
      return has(state.head) || (bring('HEAD') && has(state.head)) ? { status: 'ok', commit: state.head } : unreachable;
    },
    branchTip(name) {
      const ref = `refs/heads/${name}`;
      const r = online('ls-remote', [], [ref]);
      if (!r.ok) return unreachable;
      const tip = text(r).split('\n').map((l) => l.split('\t')).find(([, found]) => found === ref)?.[0] ?? null;
      return !tip || has(tip) || (bring(ref) && has(tip)) ? { status: 'ok', commit: tip } : unreachable;
    },
    fileAt(commit, file) {
      const r = git(['cat-file', 'blob', `${commit}:${file}`]);
      return r.ok ? r.out : null;
    },
    commit: (tip, files) => makeCommit(git, tip, files),
    push: (commit) => pushCommit(online, commit),
    history: (tip) => readHistory(git, tip),
    mainLine: (commit) => readMainLine(git, commit),
  };
}
