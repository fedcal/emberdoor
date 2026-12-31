/**
 * The analysis of a task on its own branch, `analysis/<key>`, read and written without the working folder (T31).
 *
 *   read(project, key)            what is there: `{ state: 'found', … }` as below, `{ state: 'absent' }`, or why nobody can say
 *   save(project, version)        one more version, as a commit on that branch of this computer. Nothing leaves it
 *   sent(project, { key, commit, author })   the platform showed this commit on the branch: this clone notes it, as `git push` does.
 *                               `author` can be null, and git then signs the note as it does its own
 *   latest(project, key)        asks the platform for the branch of the task and the main one, and notes where they are: see latest-branches.mjs
 *   author(project)               the name and the address that the person gave to git, or null when there is none, and in `emails` every address that is
 *                               in its settings, the one in use last. It throws when git does not say
 *
 * What is read is what git has here: the branch of this computer, or the one that was last fetched when that is further on. Only
 * `latest` asks the platform. When there is no branch any more, after a merge, the main branch is looked at. Found or absent, `hasPlatform`
 * says whether the project has one, and `fetched` when git fetched last from it, or null when nobody knows (last-fetch.mjs).
 *
 * `no-repository` only when git said so. Without git it is `no-git`, without an answer in time `git-silent`, and `git-refused` for all
 * else: none of them says that there is no analysis.
 *
 * Found: `language`, `path`, `commit` of the last version, `text`, `document` (the digest of the bytes that git has), `versions`, the
 * oldest first, each `{ number, commit, by, email, at, text }`, `relation` to the platform's branch (`only-here`, `same`, `ahead`, `behind`,
 * `apart`), `unsent`, the commits that the platform's branch does not have, `there` and `start`, from where the first of them goes on.
 *
 * A version is a commit that changed the file, so its number is a count, and one that was made outside the app counts as well.
 * When a part of the history is not here, nobody knows the number: that is `history-not-read`, and never a smaller number.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { branchOf, fileIn, folderOf, LANGUAGES, pathOf } from '../../core/tasks/analysis.mjs';
import { LARGEST } from '../../core/tasks/document/read.mjs';
import { createDigest } from './digest.mjs';
import { createGitObjects } from './git-objects.mjs';
import { createBringing } from './latest-branches.mjs';
import { createOwnGit, HOOKS_OFF, isNoRepository, no, whyNotMove } from './git-own.mjs';
import { lastFetch } from './last-fetch.mjs';
import { ownWriter } from './program.mjs';

const ASK_MS = 10_000;
/** The list of the tasks asks for each of them: one look at the branches is enough for all. */
const FRESH_MS = 2_000;
const MOST_TEXTS = 500;
const MOST_ANSWERS = 200;
const HERE = 'refs/heads/analysis/';
const REMOTE = 'refs/remotes/origin/';
const THERE = `${REMOTE}analysis/`;
const NOWHERE = /^0+$/;

/** A reason to stop, which is an answer and not a failure of the app. */
class Stop extends Error {}
const stop = (state) => { throw new Stop(state); };

const named = (refs, start) => new Map(refs.filter(([name]) => name.startsWith(start)).map(([name, commit]) => [name.slice(start.length), commit]));
const linesOf = (text) => text.split('\n').filter(Boolean);
const idOf = (bytes, length) => createHash(length === 64 ? 'sha256' : 'sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

/** Why git gave nothing to read, or null when it did. */
const troubleOf = (answer) => (answer.code === 0 ? null : answer.program === null ? 'no-git' : answer.code === null ? 'git-silent' : isNoRepository(answer) ? 'no-repository' : 'git-refused');
/** For what is only read: an answer that did not come is never taken for a no. */
const answered = (run) => async (...given) => { const answer = await run(...given); return answer.code === null ? stop('git-silent') : answer; };
const reading = (git, project, work) => answerOf(() => git.inOwn(project, ({ own, theirs, ...more }) => work({ ...more, own: answered(own), theirs: answered(theirs) })));

/** Whether git ended well; `inOwn` turns any other end into an answer of its own. */
async function answerOf(work) {
  try {
    const found = await work();
    return found?.ok === false ? { state: found.detail } : found;
  } catch (error) {
    if (error instanceof Stop) return { state: error.message };
    throw error;
  }
}

/* ------------------------------------------------------------------ the branches */

/** The commit where a new branch starts: the main one of the platform, or what is open here when the project has no platform. */
async function startOf(theirs, refs) {
  const main = refs.find(([name]) => name === `${REMOTE}HEAD`)?.[1] ?? null;
  const hasRemote = refs.some(([name]) => name.startsWith(REMOTE));
  if (main || hasRemote) return { main, hasRemote };
  const { code, stdout } = await theirs(['rev-parse', '--verify', '-q', 'HEAD^{commit}']);
  return { main: code === 0 ? stdout.trim() : null, hasRemote };
}

async function onMain(ask, main, prefix) {
  if (!main) return new Set();
  const names = (await ask(['--literal-pathspecs', 'ls-tree', '-r', '-z', '--full-tree', '--name-only', main, '--', `${prefix}docs/tasks/`])).split('\0');
  return new Set(names.map((name) => name.slice(`${prefix}docs/tasks/`.length).split('/')).filter(([key, file, more]) => more === undefined && LANGUAGES.some((language) => key && file && fileIn('x', [file]).language === language)).map(([key]) => key));
}

const branches = (git, project, { prefix, fetches }) => reading(git, project, async ({ ask, theirs, askTheirs }) => {
  const refs = linesOf(await askTheirs(['for-each-ref', '--format=%(refname) %(objectname)', HERE, REMOTE])).map((line) => line.split(' '));
  const { main, hasRemote } = await startOf(theirs, refs);
  const { code, stdout: address } = await theirs(['remote', 'get-url', 'origin']);
  const platform = { hasPlatform: hasRemote || code === 0, fetched: code === 0 ? await lastFetch(fetches, address.trim()) : null };
  return { state: 'ok', prefix, main, hasRemote, platform, here: named(refs, HERE), there: named(refs, THERE), onMain: await onMain(ask, main, prefix) };
});

async function relationOf(own, here, there) {
  if (!there) return 'only-here';
  if (!here) return 'behind';
  if (here === there) return 'same';
  const isBefore = async (one, other) => (await own(['merge-base', '--is-ancestor', one, other])).code;
  if (await isBefore(there, here) === 0) return 'ahead';
  return await isBefore(here, there) === 0 ? 'behind' : 'apart';
}

/** Where the document of the task is read, or null when nothing here has one. */
async function tipOf(own, known, key) {
  const [here, there] = [known.here.get(key) ?? null, known.there.get(key) ?? null];
  if (!here && !there) return known.onMain.has(key) ? { tip: known.main, here, there, relation: 'only-here', isMerged: true } : null;
  const relation = await relationOf(own, here, there);
  return { tip: relation === 'behind' ? there : here, here, there, relation, isMerged: false };
}

/* ------------------------------------------------------------------ the document */

/** The one file of the analysis at `tip`. A link, two languages, or a name that is nearly ours is never read. */
async function fileAt(ask, { tip, key, prefix }) {
  const folder = `${prefix}${folderOf(key)}/`;
  const listed = (await ask(['--literal-pathspecs', 'ls-tree', '-z', '-l', '--full-tree', tip, '--', folder])).split('\0').filter(Boolean).map((line) => {
    const [facts, name] = line.split('\t');
    const [mode, , id, size] = facts.split(/ +/);
    return { name: name.slice(folder.length), mode, id, size: Number(size) };
  });
  const { state, path, language } = fileIn(key, listed.map(({ name }) => name));
  if (state !== 'found') return state === 'absent' ? null : stop(state);
  const { mode, id, size } = listed.find(({ name }) => path.endsWith(`/${name}`));
  if (!['100644', '100755'].includes(mode)) stop('not-a-file');
  return size > LARGEST ? stop('too-large') : { path: `${prefix}${path}`, language, id };
}

/** Each commit that left another text of the document, the oldest first. A merge counts for what it changed on this branch. */
async function historyOf(own, { tip, key, known }) {
  const until = known.main && !known.onMain.has(key) && known.main !== tip ? [`^${known.main}`] : [];
  const paths = LANGUAGES.map((language) => `${known.prefix}${pathOf(key, language)}`);
  const { code, stdout } = await own(['--literal-pathspecs', '-c', 'core.quotePath=false', 'log', '-m', '--first-parent', '--no-show-signature', '--raw', '--no-abbrev', '--no-renames', '--format=%x01%H%x00%an%x00%aI%x00%ae', tip, ...until, '--', ...paths]);
  if (code !== 0) stop('history-not-read');
  return stdout.split('\u0001').slice(1).reverse().flatMap((entry) => {
    const [head, ...raw] = linesOf(entry);
    const [commit, by, at, email] = head.split('\0');
    const id = raw.map((line) => line.split(' ')[3]).findLast((one) => !NOWHERE.test(one));
    return id ? [{ commit, by, at, email, id }] : [];
  }).map((version, i) => ({ number: i + 1, ...version }));
}

/** The texts by the id of their bytes, which never change. One that is not UTF-8 is null: a program gives its output as text. */
function createTexts() {
  const kept = new Map();
  return async function textOf(own, id) {
    if (kept.has(id)) return kept.get(id);
    const { code, stdout } = await own(['cat-file', 'blob', id]);
    if (code !== 0) stop('history-not-read');
    const text = idOf(Buffer.from(stdout, 'utf8'), id.length) === id ? stdout : null;
    if (kept.size >= MOST_TEXTS) kept.delete(kept.keys().next().value);
    kept.set(id, text);
    return text;
  };
}

/** The commits that go out one by one, and from where the first goes on. Null when the two branches have parted, or nobody knows. */
async function unsentOf(ask, { here, there, relation }, { main, hasRemote }) {
  if (!hasRemote || !here || ['same', 'behind'].includes(relation)) return [];
  if (relation === 'apart' || !(there ?? main)) return null;
  return linesOf(await ask(['rev-list', '--first-parent', '--reverse', `${there ?? main}..${here}`]));
}

const readOne = ({ git, texts, digest }, project, key, known) => reading(git, project, async ({ own, ask }) => {
  const at = await tipOf(own, known, key);
  const file = at && await fileAt(ask, { tip: at.tip, key, prefix: known.prefix });
  if (!file) return { state: 'absent', here: at?.here ?? null, there: at?.there ?? null, relation: at?.relation ?? 'only-here' };
  const text = await texts(own, file.id) ?? stop('not-utf8');
  const versions = await Promise.all((await historyOf(own, { tip: at.tip, key, known })).map(async ({ id, ...version }) => ({ ...version, text: await texts(own, id) })));
  if (versions.at(-1)?.text !== text) stop('history-not-read');
  const { here, there, relation, isMerged } = at;
  return {
    state: 'found', language: file.language, path: file.path, commit: versions.at(-1).commit, text, document: digest.sha256(text), versions,
    relation, isMerged, unsent: await unsentOf(ask, at, known), here, there, start: known.main,
  };
});

/* ------------------------------------------------------------------ writing */

/** The branch of this computer goes on to where the platform's is, only when it was before it and nobody has it open. */
const bringUp = (git, project, { key, here, there, author }) => git.inOwn(project, async ({ theirs, askTheirs }) => {
  const wrong = await whyNotMove(askTheirs, `${HERE}${key}`);
  if (wrong) return wrong;
  const { code } = await theirs(['update-ref', '--no-deref', `${HERE}${key}`, there, here], { env: signedBy(author) });
  return code === 0 ? { ok: true } : no('changed', 'branch-moved');
});
const signedBy = ({ name, email }) => ({ GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email });

/** Counts what this app did to the branches. More than one of these adapters is there, and what one of them did the others see at once. */
let moves = 0;
const moved = () => { moves += 1; };

/** What is there now, with as few questions to git as can be. */
function createLook({ git, asked, now }) {
  const parts = { git, texts: createTexts(), digest: createDigest() };
  let last = null;
  async function look(project) {
    const { trouble, stdout } = await asked(project, ['rev-parse', '--show-prefix', '--path-format=absolute', '--git-path', 'FETCH_HEAD', '--git-common-dir']);
    if (trouble) return { state: trouble };
    const [prefix, fetched, common] = stdout.split('\n');
    return branches(git, project, { prefix, fetches: [fetched, path.join(common, 'FETCH_HEAD')] });
  }
  /** Those who ask together, or just after, get the same answer. */
  function known(project) {
    if (last?.project !== project || last.moves !== moves || now() - last.at > FRESH_MS) last = { project, moves, at: now(), found: look(project) };
    return last.found;
  }
  /** The last answer about each task, which holds as long as its branches and the main one are where they were. */
  const answers = new Map();
  async function read(project, key) {
    const found = await known(project);
    if (found.state !== 'ok') return found;
    const answer = await readIn(project, key, found);
    return ['found', 'absent'].includes(answer.state) ? { ...answer, ...found.platform } : answer;
  }
  async function readIn(project, key, found) {
    const [here, there] = [found.here.get(key) ?? null, found.there.get(key) ?? null];
    if (!here && !there && !found.onMain.has(key)) return { state: 'absent', here, there, relation: 'only-here' };
    const [id, places] = [JSON.stringify([project, key]), [here, there, found.main].join()];
    if (answers.get(id)?.places !== places) {
      const answer = await readOne(parts, project, key, found);
      // Why something could not be read may be over the next time.
      if (!['found', 'absent'].includes(answer.state)) return answer;
      if (answers.size >= MOST_ANSWERS) answers.delete(answers.keys().next().value);
      answers.set(id, { places, answer });
    }
    return answers.get(id).answer;
  }
  return { known, read, forget: moved };
}

function createWriting({ git, objects, known, read, forget }) {
  /**
   * One commit after what is there. `seen` is the commit of the version that the person had before them, or null when there was
   * none; `filesFor({ before, prefix })` gives the files. With `movesNothing` the commit goes on from what the platform has, and no
   * branch of this computer is touched: a folder where somebody has the branch open does not matter then.
   */
  async function put(project, { key, filesFor, seen, movesNothing = false, message, author, at }) {
    forget();
    const found = await known(project);
    const before = await read(project, key);
    if (!['found', 'absent'].includes(before.state)) return no('not-allowed', before.state);
    if ((before.commit ?? null) !== seen) return no('changed', 'other-version');
    if (before.relation === 'apart') return no('changed', 'apart');
    if (movesNothing && before.unsent?.length !== 0) return no('changed', 'not-sent');
    const [here, there] = [movesNothing ? null : before.here, before.there];
    const start = here ? null : there ?? found.main;
    if (!here && !start) return no('not-allowed', found.hasRemote ? 'no-main-branch' : 'no-commit');
    if (here && before.relation === 'behind') {
      const moved = await bringUp(git, project, { key, here, there, author });
      if (!moved.ok) return moved;
    }
    const made = await objects.commit({ project, branch: branchOf(key), expected: here && before.relation === 'behind' ? there : here, base: start, movesNothing, files: filesFor({ before, prefix: found.prefix }), message, author, at });
    forget();
    return made;
  }
  const save = (project, { language, text, ...version }) => put(project, {
    ...version, filesFor: ({ before, prefix }) => [{ path: before.path ?? `${prefix}${pathOf(version.key, language)}`, text }],
  });

  async function sent(project, { key, commit, author }) {
    const { there = null } = await read(project, key);
    const noted = await git.inOwn(project, ({ theirs }) => theirs(['update-ref', '--no-deref', `${THERE}${key}`, commit, there ?? '0'.repeat(commit.length)], author ? { env: signedBy(author) } : {}));
    forget();
    return noted.code === 0;
  }
  return { put, save, sent };
}

/** All of it, `put` included, for approval-files.mjs. The adapter that every service gets has no `put`: with it any of them could write an approval. */
export function createBranchWork(given, { startProgram, now = () => performance.now() } = {}) {
  const git = createOwnGit(given, startProgram);
  const person = ownWriter('git', given, startProgram);
  const asked = async (project, args) => {
    const answer = await person.start([...HOOKS_OFF, '-C', project, ...args], { timeoutMs: ASK_MS, env: { GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' } });
    return { code: answer.code, trouble: troubleOf(answer), stdout: answer.stdout.replace(/\n$/, '') };
  };
  const look = createLook({ git, asked, now });
  return { git, asked, ...look, ...createWriting({ git, objects: createGitObjects(given, { startProgram }), ...look }) };
}

/** `startProgram` is for the tests. */
export function createAnalysisBranch(given, options) {
  const { asked, read, save, sent } = createBranchWork(given, options);
  const bring = createBringing(given, options);
  const latest = async (...one) => { try { return (await bring(...one)).state; } finally { moved(); } };

  /** Every value of all the settings, the one in use last. When there is none git ends with 1. */
  async function valuesOf(project, name) {
    const { code, trouble, stdout } = await asked(project, ['config', '--get-all', name]);
    if (trouble && code !== 1) throw new CommandError(`analysis-${trouble}`);
    return stdout.split('\n').map((one) => one.trim());
  }

  return Object.freeze({
    read,
    // These change the project of a person: under the example they are refused, whoever asks.
    save: (...one) => given.project.changing(save)(...one),
    sent: (...one) => given.project.changing(sent)(...one),
    latest: (...one) => given.project.changing(latest)(...one),
    async author(project) {
      const [names, emails] = [await valuesOf(project, 'user.name'), await valuesOf(project, 'user.email')];
      const [name, email] = [names.at(-1), emails.at(-1)];
      return name && email ? { name, email, emails: emails.filter(Boolean) } : null;
    },
  });
}
