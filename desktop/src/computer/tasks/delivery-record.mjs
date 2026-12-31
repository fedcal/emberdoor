/**
 * The delivery record of a project as it is on the remote now, and the word of GitHub on the change of one task. Only read.
 *
 *   read(project)                      { state: 'read', file, tip, rewritten, problems, tasks, releases, others }
 *                                      { state: 'not-used' }, when the main branch has no delivery file or this is no repository
 *                                      { state: 'not-read', reason }, for all else: a reason of main-branch-file.mjs, of the
 *                                      workbench, or `no-answer` for a program that said nothing that can be understood
 *   change(project, repository, key)   what `delivery read <key> --json` printed, for core/tasks/delivery-answer.mjs
 *
 * The program of the plugin reads the record and checks it. It runs in a folder of its own, which has the delivery file of the
 * main branch and the address of the remote, and goes away afterwards. So neither the file of the working folder nor a
 * reference in the project counts, which a person or the author of a task can change, and nothing is written in the project.
 *
 * `others` has the files of other folders of the same branch, out of the same fetch: `{ [folder]: [{ path, state, text }] }`. One
 * that is no plain file, is too long or is not UTF-8 is `damaged`, with no text. Whoever adds a folder here has to
 * know that the program finds a problem in every place of the branch that it does not know.
 *
 * A folder that is new each time cannot tell that the branch was written again. So the last commit that was read is kept while the
 * app runs, and a branch that does not have it is `rewritten`. When another reading ended in between, this one looks again, for
 * what both have seen: else each would find its own commit there, and neither that one of them was lost. It is not kept on the disk: a team that starts its record
 * again, as it may, would find every task closed for good.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DELIVERY_NAME } from '../../core/delivery-file.mjs';
import { PRODUCT } from '../../core/identity.mjs';
import { parseJson } from '../../core/parse-json.mjs';
import { recordIn } from '../../core/tasks/delivery-answer.mjs';
import { MAX_BYTES } from '../../core/tasks/rules.mjs';
import { readVariable } from '../environment.mjs';
import { gitReaderOf } from './git-reader.mjs';
import { runProgram } from './program.mjs';

/** The folders of the branch that somebody reads besides the steps. None yet. */
const ALSO = Object.freeze([]);
const NETWORK_MS = 30_000;
/** How often one reading looks, when others end while it goes on. */
const MOST_LOOKS = 4;
/** Each is read by a git of its own. */
const MOST_FILES = 500;
/** What the sign-in of the person needs, for git and for `gh`. The workbench passes no more than a program without a network needs. */
const SIGN_IN = ['SSH_AUTH_SOCK', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR'];
const PLUGIN = `${PRODUCT.marketplace}-delivery`;
const SETTINGS = ['settings.json', 'settings.local.json'];
const ENTRY = /^(\d{6}) blob ([0-9a-f]{40}|[0-9a-f]{64}) +(\d+)\t([\s\S]+)$/;

/** A reason to stop, which is an answer and not a failure of the app. */
class Stop extends Error {}
const stop = (reason) => { throw new Stop(reason); };
async function whole(asked) {
  const { code, stdout } = await asked;
  return code === 0 ? stdout : stop('unreadable');
}

/** Whether the project itself has this plugin on or off: `{ name: true | false }`. The kernel asks the folder it runs in, and nothing else of these files is taken. */
async function switchedIn(project) {
  const files = await Promise.all(SETTINGS.map(async (name) => {
    try { return parseJson(await readFile(path.join(project, '.claude', name), 'utf8'))?.enabledPlugins ?? {}; } catch { return {}; }
  }));
  return Object.fromEntries(files.flatMap((one) => Object.entries(one)).filter(([name, on]) => name.split('@')[0] === PLUGIN && typeof on === 'boolean'));
}

/** What the program needs in its folder: a repository with the address, the delivery file, and the switch of the project. */
async function prepare(copy, { start, project, file, remote }) {
  await whole(start([])('init', '-q', '--template=', `--object-format=${remote.format}`, copy));
  await whole(start(['-C', copy])('config', 'remote.origin.url', remote.address));
  const put = async (folder, name, text) => { await mkdir(path.join(copy, folder), { recursive: true }); await writeFile(path.join(copy, folder, name), text); };
  await put(file.folder, DELIVERY_NAME, file.text);
  const switched = await switchedIn(project);
  if (Object.keys(switched).length > 0) await put('.claude', SETTINGS[0], JSON.stringify({ enabledPlugins: switched }));
}

/** One file of the branch, or `damaged` when it is not one that somebody can read. */
async function fileIn(git, line) {
  const [, mode, id, size, name] = ENTRY.exec(line) ?? stop('unreadable');
  const damaged = Object.freeze({ path: name, state: 'damaged', text: null });
  if (mode !== '100644' || Number(size) > MAX_BYTES) return damaged;
  const text = await whole(git('cat-file', 'blob', id));
  // What was not UTF-8 has become this mark on its way here.
  return text.includes('\uFFFD') ? damaged : Object.freeze({ path: name, state: 'read', text });
}

async function othersAt(git, tip, folders) {
  const all = [];
  for (const folder of folders) {
    const lines = tip === null ? [] : (await whole(git('ls-tree', '-r', '-l', '-z', '--full-tree', tip, '--', `${folder}/`))).split('\0').filter(Boolean);
    if (lines.length > MOST_FILES) stop('too-much');
    const files = [];
    for (const line of lines) files.push(await fileIn(git, line));
    all.push([folder, files]);
  }
  return Object.fromEntries(all);
}

/** The first of the commits that were read before which the branch no longer has, or null. One that is not there at all is one that it does not have. */
async function lostOf(git, commits, tip) {
  for (const seen of commits) {
    if (seen === tip) continue;
    if (tip === null) return seen;
    const { code } = await git('merge-base', '--is-ancestor', seen, tip);
    if (code === null) stop('unreadable');
    if (code !== 0) return seen;
  }
  return null;
}

/** `lookAt(given, before)`: one look in a folder of its own, as `{ lost, answer }`. `before` are the commits that the branch has to have. */
function createLooking(workbench, online, { temporary, also }) {
  async function readIn(copy, { project, file, remote }, before) {
    const start = await gitReaderOf(project, workbench.describe) ?? stop('no-git');
    await prepare(copy, { start, project, file, remote });
    const printed = await workbench.delivery(project, ['status', '--fetch', '--json'], { ...online, cwd: copy });
    if (printed.refused) stop(printed.refused);
    const record = recordIn(printed) ?? stop('no-answer');
    const git = start(['-C', copy]);
    const lost = await lostOf(git, before, record.tip);
    return { lost, answer: Object.freeze({ state: 'read', file: file.text, rewritten: lost !== null, ...record, others: await othersAt(git, record.tip, also) }) };
  }

  return async function lookAt(given, before) {
    const copy = await mkdtemp(path.join(temporary, `${PRODUCT.command}-record-`)).catch(() => stop('unreadable'));
    // What cannot be removed is left to the system, which empties that folder: the answer is still the right one.
    try { return await readIn(copy, given, before); } finally { await rm(copy, { recursive: true, force: true, maxRetries: 3 }).catch(() => {}); }
  };
}

/** For the tests: `temporary` is where the folder is made, and `also` the other folders of the branch that are read. */
export function createDeliveryRecord({ workbench, mainBranchFile, env = {} }, { temporary = os.tmpdir(), also = ALSO } = {}) {
  const signIn = Object.fromEntries(SIGN_IN.map((key) => [key, readVariable(env, key)]).filter(([, value]) => value !== undefined));
  const online = Object.freeze({ env: signIn, timeoutMs: NETWORK_MS, start: runProgram });
  const lookAt = createLooking(workbench, online, { temporary, also });
  const lastSeen = new Map();

  /** One answer that takes in what every other reading has seen until it ends. */
  async function readAll(given) {
    const place = `${given.project}\0${given.remote.address}`;
    let mine = null;
    for (let i = 0; i < MOST_LOOKS; i += 1) {
      const seen = lastSeen.get(place) ?? null;
      const { lost, answer } = await lookAt(given, [seen, mine].filter((one) => one !== null));
      const now = lastSeen.get(place) ?? null;
      // What was lost is kept, so that it is still missing the next time.
      if (lost !== null || now === seen || now === answer.tip) {
        const kept = lost ?? answer.tip;
        if (kept !== null) lastSeen.set(place, kept);
        return answer;
      }
      mine = answer.tip ?? mine;
    }
    return stop('unreadable');
  }

  return Object.freeze({
    async read(project) {
      const file = (await mainBranchFile.latest(project, [DELIVERY_NAME]))[DELIVERY_NAME];
      if (['absent', 'no-repository'].includes(file.state)) return { state: 'not-used' };
      if (file.state !== 'read') return { state: 'not-read', reason: file.state };
      const remote = await mainBranchFile.remote(project);
      if (remote.state !== 'read') return { state: 'not-read', reason: remote.state };
      try { return await readAll({ project, file, remote }); } catch (error) {
        if (error instanceof Stop) return { state: 'not-read', reason: error.message };
        throw error;
      }
    },
    change: (project, repository, key) => workbench.delivery(project, ['read', key, '--repository', repository, '--json'], online),
  });
}
