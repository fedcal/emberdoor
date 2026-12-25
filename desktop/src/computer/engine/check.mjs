/**
 * Asks this computer whether the engine can work, and starts no session and no model:
 *
 *   claude --version              the version
 *   claude auth status            whether somebody is signed in: "Exits with code 0 if logged in, 1 if not"
 *   claude plugin list --json     the plugins, for the folder that is asked about
 *
 * The first two are on https://code.claude.com/docs/en/cli-reference, the third on
 * https://code.claude.com/docs/en/plugins/cli-reference, read on 25 December 2026. docs/tasks/c0.md has the rest.
 *
 * What `auth status` prints can hold the account, so it goes nowhere: there is no pipe to read it from.
 */
import { spawn } from 'node:child_process';
import { mayAskSignIn, piecesOf } from '../../core/engine/readiness.mjs';
import { readPlugins } from '../../core/plugin-list.mjs';
import { askForPlugins, hereIn, locateClaude } from '../locate.mjs';

/** The official page on how to install Claude Code. */
export const GUIDE = 'https://code.claude.com/docs/en/setup';
const SIGN_IN_MS = 10_000;
const SAID = { 0: 'yes', 1: 'no' };
const LATE = 'unfinished';
const NO_LIST = { timeout: 'timeout', ERR_CHILD_PROCESS_STDIO_MAXBUFFER: 'too-much' };
const noList = (reason) => ({ state: 'unknown', reason, plugins: [], unreadable: 0 });

/** The exit code of a program, or null when it did not end by itself or never started. */
const codeOf = (program, args, options) => new Promise((resolve) => {
  try {
    spawn(program, args, { ...options, stdio: 'ignore', windowsHide: true, shell: false }).once('error', () => resolve(null)).once('exit', (code) => resolve(code));
  } catch { resolve(null); }
});

/**
 * Nobody waits longer than `ms`, and the program goes on to its end: it may be renewing the sign-in, and one that is cut
 * off there can sign the person out (changelog of Claude Code, 2.1.301 and 2.1.317). While it goes on no second one starts.
 *
 * `before()` counts those that have started. One that began after somebody asked is as new as their own would be, so who
 * waited for their turn meanwhile gets its answer: the page and a start that ask together start one.
 */
function createSignIn(ms) {
  let going = null;
  let started = 0;
  let last = null;
  async function askOnce(machine, program, before) {
    if (last !== null && last.number > before && last.program === program) return last.said;
    if (going === null) started += 1;
    const number = started;
    going ??= codeOf(program, ['auth', 'status'], { cwd: machine.home, env: machine.env }).finally(() => { going = null; });
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, ms, LATE); });
    const code = await Promise.race([going, late]);
    clearTimeout(timer);
    if (!Object.hasOwn(SAID, code)) return { state: 'not-known', reason: code === LATE ? LATE : 'no-answer' };
    last = { number, program, said: { state: SAID[code], reason: null } };
    return last.said;
  }
  return { ask: askOnce, before: () => started };
}

async function askList(machine, program, folder) {
  const { list, code, reason } = await askForPlugins(machine, program, folder);
  if (!list) return noList(reason ? NO_LIST[reason] ?? 'failed' : code === 0 ? 'odd' : 'refused');
  const found = readPlugins(list, await hereIn(list, folder, machine.files));
  return found ? { state: 'read', reason: null, ...found } : noList('odd');
}

/** One after the other, also when the one before failed. */
function createTurns() {
  let last = Promise.resolve();
  return (ask) => {
    const mine = last.then(ask);
    last = mine.catch(() => {});
    return mine;
  };
}

/**
 * The check of the whole app: main/engine.mjs makes the only one and gives it to the page and to the port, so that both say
 * the same and never ask Claude Code at the same time. `describe` answers what the workbench knows of this computer.
 */
export function createEngineCheck({ describe, now = () => new Date().toISOString(), signInMs = SIGN_IN_MS }) {
  const signIn = createSignIn(signInMs);
  const inTurn = createTurns();

  /**
   * The facts of core/engine/readiness.mjs, without a folder of this computer. `folder` is the open project, or null. One
   * after the other: two programs that renew the same sign-in together get in each other's way. When `signal` is raised
   * nothing more is started.
   */
  async function ask({ folder, signal }, before) {
    const machine = await describe({ again: true, project: folder, signal });
    const { state, version = null, reason = null, program = null } = await locateClaude(machine);
    const about = { at: now(), inProject: folder !== null, claude: { state, version, reason, canAsk: Boolean(program) } };
    const mayAsk = state === 'found' && program !== null && mayAskSignIn(version) && !signal?.aborted;
    if (!mayAsk) return { ...about, signedIn: { state: 'not-known', reason: 'not-asked' }, list: noList('not-asked') };
    // Outside the project: its settings can name a program that gives a key, and a project can come from anyone.
    const signedIn = await signIn.ask(machine, program, before);
    const stop = signal?.aborted || signedIn.reason === LATE;
    return { ...about, signedIn, list: stop ? noList('not-asked') : await askList(machine, program, folder ?? machine.home) };
  }

  const look = (about) => { const before = signIn.before(); return inTurn(() => ask(about, before)); };
  return Object.freeze({
    look,
    /** `check` of an `EngineProgram` (interface 3 of docs/requirements/app-tasks-interfaces.md). */
    check: async (project) => piecesOf(await look({ folder: project })),
  });
}
