/**
 * Asks the platform where the branch of an analysis and the main branch are now, and brings both here, as `git fetch` does for these two alone.
 * Without it an answer that a colleague took back is seen only after somebody runs that command.
 *
 *   bring(project, key)   `{ state, known, tip, main }`. The state is 'ok' when both are as the platform said in this call; `gone` when the platform does not have any more what this clone
 *                         knows: the branch, and no analysis on the main one, or an answer to it, such as a withdrawal. Then nothing
 *                         moves, `known` is the commit here that has it, and `tip` (null without a branch) and `main` are where the platform is:
 *                         their objects are here. Any other word of main-branch-file.mjs is why nobody can say
 *
 * What the platform names is fetched into a repository of our own, empty but for the commits that are here already, over the store of objects of
 * the project. So nothing of the project runs, and only what is new comes. Then the two notes of the clone, `refs/remotes/origin/…`, go
 * from where they were to where the platform is. No branch of the person moves, and no file. After a merge that took the branch away,
 * its note goes as with `git fetch --prune`: the answers are then those of the main branch, when it has every one that is known here.
 */
import { constants } from 'node:fs';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PRODUCT } from '../../core/identity.mjs';
import { branchOf, folderOf } from '../../core/tasks/analysis.mjs';
import { addressOf, mainOf, NOT_IDLE, settingsOf, signInOf, SILENT, starterOf, Stop, stop, whole } from './main-branch-file.mjs';

/** Twice, and what comes after it, fit in what the port of the engine gives to this question. */
const NETWORK_MS = 15_000;
const REMOTE = 'refs/remotes/origin/';
const FETCH = ['fetch', '-q', '--no-tags', '--no-write-fetch-head', '--no-recurse-submodules', '--no-auto-maintenance', 'origin'];
/** git notes who moved a branch, and would stop when the person has no name yet. */
const SIGNED = Object.freeze({ GIT_COMMITTER_NAME: PRODUCT.command, GIT_COMMITTER_EMAIL: '' });

/** `{ common, format, prefix }`: where the repository is, the kind of its ids, and where the project is in it. */
async function placeOf(git) {
  const [common, format, prefix] = (await whole(git('rev-parse', '--path-format=absolute', '--git-common-dir', '--show-object-format', '--show-prefix'))).split('\n');
  return path.isAbsolute(common) ? { common, format, prefix } : stop('unreadable');
}

async function tipOf(git, name) {
  const { code, stdout } = await git('rev-parse', '--verify', '-q', `${REMOTE}${name}`);
  return code === 0 ? stdout.trim() : code === 1 ? null : stop('unreadable');
}

/** What the platform has now, by the name of the branch. The main one has to be the one that this clone knows. */
async function namedThere(ask, main, branch) {
  const lines = (await whole(ask('ls-remote', '--symref', 'origin', 'HEAD', `refs/heads/${main}`, `refs/heads/${branch}`), 'not-fetched')).split('\n').map((line) => line.split('\t'));
  const at = (name) => lines.find(([first, second]) => second === name && !first.startsWith('ref: '))?.[0] ?? null;
  const head = lines.find(([first, second]) => second === 'HEAD' && first.startsWith('ref: refs/heads/'))?.[0].slice('ref: refs/heads/'.length);
  if (!head || !at(`refs/heads/${main}`)) stop('not-fetched');
  return head === main ? { main: at(`refs/heads/${main}`), tip: at(`refs/heads/${branch}`) } : stop('main-branch-differs');
}

/** Each of `wanted`, `{ name, to }`, is in the store of the project afterwards, with all that it needs. */
async function fetchAll({ ask, own }, wanted, known) {
  for (const [i, commit] of known.filter(Boolean).entries()) await whole(own('update-ref', `refs/known/${i}`, commit), 'not-fetched');
  await whole(ask(...FETCH, ...wanted.map(({ name }, i) => `+refs/heads/${name}:refs/new/${i}`)), 'not-fetched');
  for (const [i, { to }] of wanted.entries()) if ((await whole(own('rev-parse', '--verify', '-q', `refs/new/${i}`), 'not-fetched')).trim() !== to) stop('not-fetched');
}

/** From where it was seen a moment ago, or already there: the person can have fetched in the meantime. `to` null takes the note away. */
async function move(git, { name, from, to }) {
  const ref = `${REMOTE}${name}`;
  const { code } = await git('update-ref', '--no-deref', ...(to ? [ref, to, from ?? '0'.repeat(to.length)] : ['-d', ref, from]));
  if (code !== 0 && await tipOf(git, name) !== to) stop('not-fetched');
}

/** The ids of the bytes of the answers. What has no number for its name counts for nothing, so it is not missed. */
const ANSWER = /^\d+ blob ([0-9a-f]+)\t.*\/[1-9][0-9]{0,5}\.json$/;

/**
 * Whether each answer that is read here now is still read once the notes have moved: the same bytes, also under another number
 * (lost-answers.mjs). Answers are never changed or deleted, so one that is missing was lost with its branch, and without it a yes that was
 * taken back would hold again.
 */
async function hasAllAnswers(own, folder, before, after) {
  const answersAt = async (commit) => (commit ? (await whole(own('ls-tree', '-r', commit, '--', `${folder}/approvals/`))).split('\n').map((line) => ANSWER.exec(line)?.[1]).filter(Boolean) : []);
  const [known, there] = [await answersAt(before), new Set(await answersAt(after))];
  return known.every((one) => there.has(one));
}

async function bringInto(copy, { start, git, project, key, protocols, networkMs, signIn }) {
  const [main, address, { common, format, prefix }] = [await mainOf(git), await addressOf(git, protocols), await placeOf(git)];
  const branch = branchOf(key);
  const tip = await tipOf(git, branch);
  await whole(start([])('init', '-q', '--bare', '--template=', `--object-format=${format}`, copy), 'not-fetched');
  // A clone without its past says in this file where it ends.
  await copyFile(path.join(common, 'shallow'), path.join(copy, 'shallow'), constants.COPYFILE_EXCL).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  const [where, store] = [['--git-dir', copy], { GIT_OBJECT_DIRECTORY: path.join(common, 'objects') }];
  const env = { ...settingsOf([['remote.origin.url', address], ...NOT_IDLE]), ...SILENT, ...signIn, ...store, GIT_ALLOW_PROTOCOL: protocols };
  const [ask, own] = [start(where, { env, timeoutMs: networkMs, silence: 'not-fetched' }), start(where, { env: store })];

  const there = await namedThere(ask, main.branch, branch);
  const moves = [{ name: main.branch, from: main.commit, to: there.main }, { name: branch, from: tip, to: there.tip }].filter(({ from, to }) => from !== to);
  const wanted = moves.filter(({ to }) => to);
  if (wanted.length > 0) await fetchAll({ ask, own }, wanted, [main.commit, tip]);
  const folder = `${prefix}${folderOf(key)}`;
  const gone = { state: 'gone', known: tip ?? main.commit, tip: there.tip, main: there.main };
  if (tip && !there.tip && (await whole(own('ls-tree', '--name-only', there.main, '--', folder))) === '') return gone;
  if (!await hasAllAnswers(own, folder, gone.known, there.tip ?? there.main)) return gone;
  const signed = start(['-C', project], { env: SIGNED });
  for (const one of moves) await move(signed, one);
  return { state: 'ok', known: there.tip ?? there.main, tip: there.tip, main: there.main };
}

/** For the tests: `protocols` are those by which the platform may be asked, and `startProgram` starts git. */
export function createBringing({ workbench: { describe }, env = {} }, { protocols = 'https:ssh', networkMs = NETWORK_MS, startProgram } = {}) {
  return async function bring(project, key) {
    let copy = null;
    try {
      const start = await starterOf(project, describe, startProgram) ?? stop('no-git');
      copy = await mkdtemp(path.join(os.tmpdir(), `${PRODUCT.command}-latest-`)).catch(() => stop('not-fetched'));
      return await bringInto(copy, { start, git: start(['-C', project]), project, key, protocols, networkMs, signIn: signInOf(env) });
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      return { state: error.message };
    } finally {
      // What cannot be removed is left to the system, which empties that folder.
      if (copy) await rm(copy, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }
  };
}
