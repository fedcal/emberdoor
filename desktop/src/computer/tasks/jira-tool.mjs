/**
 * Runs the program of the product that reads and writes Jira (interface 2.3), given only the name of a key.
 *
 *   - The program is the one of the plugin that Claude Code has installed from us and that is on: never one of the project.
 *   - The name of the key and the email are what the person gave for this very site. A project that names another site finds none,
 *     so no file of a project can send a key somewhere else.
 *   - What it is asked goes through its standard input, and no key is ever in this app: the program finds it by its name.
 *   - One reading at a time: each one may make the system ask the person to unlock the store. A write waits for nobody, because how
 *     long after its start it can still arrive is counted from the moment that was saved before it.
 */
import { PRODUCT, MARKETPLACES } from '../../core/identity.mjs';
import { chooseInstall, isOnHere } from '../../core/plugin-state.mjs';
import { jiraNotRead, SIGN_INS, signInFrom } from '../../core/tasks/jira-task.mjs';
import { pathsOf } from '../environment.mjs';
import { askForPlugins, hereIn, locateClaude, locateNode } from '../locate.mjs';
import { ownWriter } from './program.mjs';

const PLUGIN = PRODUCT.plugin.replace(/-core$/, '-pmo');
/** The program ends by itself after 160 seconds at most. Ended before, nobody would know what it had sent. */
const RUN_MS = 170_000;
/** How long the place of the program serves: a plugin can be switched off in between. */
const STILL_MS = 60_000;

const missing = (detail) => ({ failure: jiraNotRead('program-missing', detail) });

async function locate({ workbench, project }) {
  const folder = project.folder();
  const machine = await workbench.describe({ project: folder });
  const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
  if (node.state !== 'found') return missing('node-missing');
  if (claude.state !== 'found' || !claude.program) return missing(claude.state === 'absent' ? 'plugin-missing' : 'claude-silent');
  const cwd = folder ?? machine.home;
  const { list } = await askForPlugins(machine, claude.program, cwd);
  if (!list) return missing('claude-silent');
  const ours = MARKETPLACES.map((name) => `${PLUGIN}@${name}`);
  const isHere = await hereIn(list, cwd, machine.files);
  const install = chooseInstall(list.filter((one) => ours.includes(one?.id) && typeof one.installPath === 'string'), isHere);
  if (!install || isOnHere(install, isHere) !== true) return missing('plugin-missing');
  const script = await machine.files.resolveInside(machine.pluginsDirectory, pathsOf(machine.platform).join(install.installPath, 'scripts', 'jira-task.mjs'));
  return script ? { script } : missing('plugin-missing');
}

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

/**
 * `ask(site, question, { signal, started, isWrite })`: `{ failure }` when nothing was started, `not-read` with why, else
 * `{ answer, code, reason }`: what the program printed or null, and how it ended.
 */
export function createJiraTool(given, { startProgram, clock = () => performance.now() } = {}) {
  const node = ownWriter('node', given, startProgram);
  let found = null;
  let turn = Promise.resolve();
  /** The program has no way to read the store there, and takes a key only from a variable: this app hands none on (docs/tasks/jira.md). */
  const isOnWindows = async () => (await given.workbench.describe({ project: given.project.folder() })).platform === 'win32';

  async function program() {
    const folder = given.project.folder();
    if (found?.folder === folder && clock() - found.at < STILL_MS) return found.place;
    const place = await locate(given);
    // Only a program that is there is remembered: one that was just installed is found at once.
    found = place.script ? { folder, at: clock(), place } : null;
    return place;
  }

  async function run(site, question, { signal, started }) {
    if (signal?.aborted) return { failure: jiraNotRead('stopped') };
    if (await isOnWindows()) return missing('not-on-windows');
    const signIn = signInFrom((await given.dataStore.read(SIGN_INS, site)).content, site);
    if (!signIn) return { failure: jiraNotRead('not-signed-in', 'no-key-name') };
    const { script, failure } = await program();
    if (failure) return { failure };
    const ended = await node.start([script], { timeoutMs: RUN_MS, input: JSON.stringify({ ...question, site, ...signIn }), signal, ...(started ? { started } : {}) });
    if (ended.program === null) return { failure: signal?.aborted ? jiraNotRead('stopped') : jiraNotRead('program-missing', 'node-missing') };
    return { answer: ended.code === null ? null : parsed(ended.stdout), code: ended.code, reason: ended.reason };
  }

  return Object.freeze({
    ask(site, question, how = {}) {
      if (how.isWrite) return run(site, question, how);
      const mine = turn.then(() => run(site, question, how));
      turn = mine.catch(() => {});
      return mine;
    },
  });
}
