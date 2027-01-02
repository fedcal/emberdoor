/**
 * The record's branch, written with git plumbing: no checkout, no merge, no force.
 *
 *   openRecord({ git, remote, repository }) -> {
 *     remoteState()             { status, tip, head }        what the remote has now; tip null: no record yet
 *     refresh(now)              { status, reason, tip, rewritten }   could-not-measure too when this clone may not note the tip
 *     lastSeen()                { tip, fetchedAt }           without the network
 *     unfit()                   null | why nothing is read from this clone
 *     files(tip)                Map(path -> { mode, bytes })
 *     fileAt(commit, path)      Buffer | null
 *     hasPath(commit, path)     is anything there, whether it can be read as a file or not? null: git cannot say
 *     fetchHead()               { status, reason, commit }   the tip of the default branch
 *     mainLine(commit)          { commits, complete }        it and its first parents, the newest first
 *     commit(tip, files)        { status, reason, id }       a commit that adds `files` on top of `tip`
 *     push(commit)              pushed | moved | denied | not-sent | unknown
 *     history(tip)              { complete, problems }       what no file can show: an edit, a removal, a merge
 *     whole(tip)                { files, history }           both of them, with one question less
 *     expect(commits)           commits whose files will be asked for: they are read together
 *     pushed(commit, now)       { status, reason }           this clone wrote it: it is the last tip seen
 *   }
 *
 * One record is for one look, and it asks git as seldom as it can: what the remote says at `fetchHead` also serves the
 * `refresh` after it, and the files of commits come together (lib/objects.mjs). A later `refresh` asks the remote again.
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
import { filesOf, inBatch, isCommit, openObjects } from './objects.mjs';

export const RECORD_BRANCH = 'emberdoor/delivery';
const BRANCH_REF = `refs/heads/${RECORD_BRANCH}`;
const SEEN_REF = 'refs/emberdoor/delivery';
const STAMP = 'emberdoor-delivery-fetched.json';
const MAX_FILES = 50_000;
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

/** The folder every worktree of this clone shares; null when git finds no repository. Asked once for each `git`, which is one command long. */
const folders = new WeakMap();
function commonDirOf(git) {
  if (!folders.has(git)) {
    const r = git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
    if (!r.ok) return null;
    folders.set(git, text(r));
  }
  return folders.get(git);
}
function commonDir(git) {
  const dir = commonDirOf(git);
  if (dir === null) throw new Error('git could not find the repository');
  return dir;
}

/** What a tree holds: [{ mode, oid, path }], in git's own order. */
const listFiles = (git, tip) => words(must(git(['ls-tree', '-r', '-z', '--full-tree', tip]), 'list the record').out).map((line) => {
  const tab = line.indexOf('\t');
  const [mode, , oid] = line.slice(0, tab).split(' ');
  return { mode, oid, path: line.slice(tab + 1) };
});

/** The same, from a history that only ever added files: it is all that was added. Null when that does not say it. */
function listOfAdded(history) {
  if (!history?.complete || history.problems.length || history.added.some((e) => e.path.includes('\ufffd'))) return null;
  return history.added.map((e) => [Buffer.from(e.path), e]).sort(([a], [b]) => Buffer.compare(a, b)).map(([, e]) => e);
}

/** The files of a list, in one `cat-file --batch`. */
function readFiles(git, entries) {
  if (entries.length > MAX_FILES) throw new Error(`the record has more than ${MAX_FILES} files`);
  const out = must(git(['cat-file', '--batch'], { input: entries.map((e) => `${e.oid}\n`).join('') }), 'read the record').out;
  const found = inBatch(out, entries.length);
  const files = new Map();
  for (const [i, e] of entries.entries()) {
    if (!found?.[i]) throw new Error('git could not read a file of the record');
    files.set(e.path, { mode: e.mode, bytes: found[i].bytes });
  }
  return files;
}

const notDone = (err, what) => ({ status: 'could-not-measure', reason: `${what}: ${err.message}`, ...(err.named ? { named: err.named } : {}) });
/** What the kernel says when it does not run a command because the settings name a program: the key, and the way out. Any other error goes on. */
function refusalOf(err, what) {
  if (!err.named) throw err;
  return notDone(err, what);
}
/** The remote has answered by now: whatever goes wrong in this clone after that takes nothing away from it. Whose record it is, only the caller knows: `isNotNoted`. */
const notNoted = (err, tip) => ({ ...notDone(err, tip ? 'the record is on the remote, and this clone did not note where it is' : 'the remote has no record yet, and this clone did not note that'), isNotNoted: true });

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
  const dir = commonDirOf(git);
  if (dir === null) return false; // no repository: every other question says so
  const objects = path.join(dir, 'objects');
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

/** What the history itself shows: every commit may only add files, on top of one parent. `added`: [{ mode, oid, path }], all that was. */
function readHistory(git, tip) {
  const commits = text(must(git(['rev-list', '--parents', tip]), 'read the history')).split('\n').map((l) => l.split(' '));
  const cut = shallowAt(git);
  const problems = commits.filter((c) => c.length > 2).map(([id]) => ({ path: `commit ${id}`, message: 'a merge: the record has one line of history' }));
  // `--always` names every commit, also one that changed nothing: git leaves out one that it cannot find, and ends with exit 0.
  const out = must(git(['diff-tree', '--stdin', '--always', '-r', '--root', '--no-renames', '--raw', '--no-abbrev', '--no-ext-diff', '--no-textconv', '-z'], { input: commits.map(([id]) => `${id}\n`).join('') }), 'read the history').out;
  const named = [];
  const added = [];
  const parts = words(out);
  for (let i = 0; i < parts.length; i += 1) {
    // A path stands only after the entry that begins with a colon, so a file called like a commit is no commit.
    if (!parts[i].startsWith(':')) { named.push(parts[i].trim()); continue; }
    const [, mode, , oid, what] = parts[i].split(' ');
    const file = parts[i += 1];
    if (what === 'A') added.push({ mode, oid, path: file });
    else problems.push({ path: file, message: `changed or removed after it was written, by commit ${named.at(-1)}` });
  }
  if (named.length !== commits.length || named.some((id, i) => id !== commits[i][0])) throw new Error('git could not read the history: a commit of the record is missing');
  return { complete: !commits.some(([id]) => cut.includes(id)), problems, added };
}

/** Another run was faster. Any other refusal is a rule or a missing permission, and trying again is no use. */
const MOVED = /\[rejected\]|lock ref|already exists|failed to update ref/;
function pushCommit(online, commit) {
  const r = online('push', ['--porcelain', '--no-follow-tags', '--no-signed'], [`${commit}:${BRANCH_REF}`]);
  if (r.ok) return 'pushed';
  if (r.refused) return 'not-sent';
  const line = r.out.toString('utf8').split('\n').find((l) => l.startsWith('!'));
  // No line about the branch: the remote was not reached, or the answer was lost after it was applied.
  if (!line) return 'unknown';
  return MOVED.test(line) ? 'moved' : 'denied';
}

/** Why git was not started for the remote, and what a person can do. No address is ever shown. */
const REFUSED = {
  settings: ({ names }) => `the files of this repository hold git settings that are not among the ones known to do no harm: ${names.join(', ')}. A setting can start a program or send git somewhere else, so git was not started for the remote. "git --no-pager config --show-origin --name-only --list" shows where they are: take them out of the repository, or set them for your own account with "git config --global"`,
  address: (_, remote, { name }) => `the remote "${remote}" is not ${name}, which the delivery file names, or its address is not an https or ssh one. The record and the delivery file are read from there and from nowhere else, so nothing was read`,
  unread: (_, remote) => `git could not say which settings this repository has, or which address the remote "${remote}" has`,
};
const NO_REPOSITORY = 'the delivery file of this clone cannot be read, or names no repository on a code platform, so nobody can say where the record is: run emberdoor delivery check';

export function openRecord({ git, remote = 'origin', repository = null }) {
  if (!isRemoteName(remote)) throw new Error('that is not the name of a remote');
  const objects = openObjects(git);
  const { has, fileAt, hasPath, expect } = objects;
  const stamp = () => path.join(commonDir(git), STAMP);
  /** The last tip seen; undefined until it was asked for. */
  let last;
  const seen = () => {
    if (last === undefined) { const r = git(['rev-parse', '--verify', '--quiet', SEEN_REF]); last = r.ok ? text(r) : null; }
    return last;
  };
  /** One process for commits with what else is asked of them, and for the last tip seen. When that names an object which is not here, only `seen` can say so. */
  const ask = (names) => {
    const found = objects.read([...names, SEEN_REF]);
    last = found.get(SEEN_REF)?.id ?? last;
    return (commit) => Boolean(found.get(isCommit(commit)));
  };
  const isBefore = (older, newer) => git(['merge-base', '--is-ancestor', older, newer]).ok;
  /**
   * From now on `tip` is the last one seen. Another look in this clone may have moved the mark since it was read here, so git
   * is told what it has to be. When it is not, it is read again, and it only ever goes on: never back to what this look knew.
   */
  const move = (tip, now) => {
    while (tip && tip !== last) {
      const was = last ?? null;
      if (git(['update-ref', SEEN_REF, tip, was ?? '0'.repeat(tip.length)]).ok) { last = tip; break; }
      last = undefined;
      // The same as before: git could not write it. Another one, that is not in the history of `tip`: what the other look saw stands.
      if (seen() === was || (last && !isBefore(last, tip))) break;
    }
    fs.writeFileSync(stamp(), `${JSON.stringify({ at: now })}\n`);
  };
  const keep = (tip, now) => {
    try { move(tip, now); } catch (err) { return notNoted(err, tip); }
    return { status: 'ok' };
  };
  const unreachable = { status: 'could-not-measure', reason: `the remote "${remote}" could not be read` };
  /** Every way to the remote is this one: the settings and the address are asked for before each call. */
  const online = (command, options, refs) => git.remote({ command, options, remote, refs }, repository);
  const bring = (...refs) => online('fetch', ['--no-tags', '--no-write-fetch-head', '--refmap='], refs).ok;
  /** What `fetchHead` read from the remote, for the one `refresh` that follows it. */
  let read = null;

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
      const state = read ?? remoteState();
      if (state.status !== 'ok') return state;
      if (!read && last === undefined) ask(state.tip ? [isCommit(state.tip)] : []);
      read = null;
      const before = seen();
      if (state.tip && !has(state.tip) && !(bring(BRANCH_REF) && has(state.tip))) return unreachable;
      const rewritten = Boolean(before) && before !== state.tip && !(state.tip && isBefore(before, state.tip));
      // The last tip seen is not moved over a rewrite, so every later run still finds it.
      const kept = rewritten ? { status: 'ok' } : keep(state.tip, now);
      if (kept.status !== 'ok') return kept;
      return { status: 'ok', tip: state.tip, rewritten };
    },
    lastSeen() {
      let fetchedAt = null;
      try { fetchedAt = JSON.parse(fs.readFileSync(stamp(), 'utf8')).at ?? null; } catch { /* never fetched, or the note was removed */ }
      return { tip: seen(), fetchedAt: typeof fetchedAt === 'string' ? fetchedAt : null };
    },
    files: (tip) => (tip ? readFiles(git, listFiles(git, tip)) : new Map()),
    whole(tip) {
      if (!tip) return { files: new Map(), history: { complete: true, problems: [] } };
      let history = null;
      let failed = null;
      try { history = readHistory(git, tip); } catch (err) { failed = err; }
      // What is wrong with the files is said first.
      const files = readFiles(git, listOfAdded(history) ?? listFiles(git, tip));
      if (failed) throw failed;
      return { files, history };
    },
    expect,
    pushed: keep,
    fetchHead() {
      const state = remoteState();
      if (state.status !== 'ok') return state;
      if (!state.head) return { status: 'could-not-measure', reason: 'the remote has no default branch' };
      // All that the next questions need, in one process: both commits, the last tip seen, and the files of the default branch.
      const names = [...filesOf(state.head), ...(state.tip ? [isCommit(state.tip)] : [])];
      const isHere = ask(names);
      if (!isHere(state.head)) {
        // The record comes along when it is missing too. When that fails, the default branch is asked for alone.
        const both = state.tip && !isHere(state.tip) && bring('HEAD', BRANCH_REF);
        if (!(both || bring('HEAD')) || !ask(names)(state.head)) return unreachable;
      }
      read = state;
      return { status: 'ok', commit: state.head };
    },
    fileAt,
    hasPath,
    commit(tip, files) {
      try { return { status: 'ok', id: makeCommit(git, tip, files) }; } catch (err) { return refusalOf(err, 'nothing was recorded'); }
    },
    push: (commit) => pushCommit(online, commit),
    history: (tip) => readHistory(git, tip),
    mainLine: (commit) => readMainLine(git, commit),
  };
}
