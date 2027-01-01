/**
 * What the app does with the programs on this computer: look for them, and run `emberdoor doctor` and `emberdoor delivery check`.
 * The CLI that runs is the installed plugin's, never a copy inside the project being looked at.
 */
import { notChecked, parseCheck } from '../core/delivery-check.mjs';
import { isNewEnough } from '../core/emberdoor-version.mjs';
import { visible } from '../core/plain.mjs';
import { commandOf, installHere } from '../core/plugin-actions.mjs';
import { childEnvironment, pathsOf, readShell } from './environment.mjs';
import { parseDoctor } from '../core/doctor-output.mjs';
import { locateClaude, locateEmberdoor, locateNode, withoutProject } from './locate.mjs';

const DOCTOR_BUDGET_MS = 60_000;
const notRun = (reason, install = null) => ({ verdict: 'not-run', reason, ...(install && { install }), checks: [], unparsed: [], examined: null, at: null });
/** Why a started program gave no result; anything else means that it never started. */
const UNFINISHED = { timeout: 'timeout', 'too-much': 'too-much', ERR_CHILD_PROCESS_STDIO_MAXBUFFER: 'too-much', stopped: 'stopped' };

/** Why the plugin's program is not started, or null. What Claude Code does not run, or did not get from us, this app does not run either. */
export function whyNot(emberdoor, node) {
  if (emberdoor.state !== 'found') return { 'cannot-ask': 'cannot-ask', timeout: 'claude-late' }[emberdoor.reason] ?? 'emberdoor';
  // Installed for another folder is not switched off: there is nothing here to switch on.
  if (emberdoor.elsewhere) return emberdoor.ours ? 'elsewhere' : 'other-marketplace';
  if (emberdoor.enabled !== true) return emberdoor.enabled === false ? 'disabled' : 'state-unknown';
  if (!emberdoor.ours) return 'other-marketplace';
  if (!isNewEnough(emberdoor.version)) return 'too-old';
  if (node.state !== 'found') return node.state === 'old' ? 'node-old' : 'node';
  return null;
}

/** The checks look at the nearest folder with the product or Git in it, which may not be the one that is open. */
async function examinedBy(files, platform, stateFolder, project) {
  const { isAbsolute, dirname } = pathsOf(platform);
  if (!stateFolder || !isAbsolute(stateFolder)) return null;
  const folder = dirname(stateFolder);
  return { folder: visible(folder), here: await files.samePlace(folder, project) };
}

/** Answers what is known of this computer: where programs are looked for, and what those that are started are given. */
function createMachine({ env, platform, home, files, run }) {
  let shell = null;

  /** The login shell can take seconds, so it is asked when the person looks for programs, and remembered. One that was stopped said nothing. */
  async function askShell(signal) {
    const said = await readShell({ env, platform, home, run, signal });
    if (!signal?.aborted) shell = said;
    return said;
  }

  /** `project` is the open one, or null: its folders are taken out of PATH, for this app and for what it starts. */
  return async ({ again = false, project = null, signal } = {}) => {
    const { searchPath: whole, claudeDirectory } = again || !shell ? await askShell(signal) : shell;
    const searchPath = await withoutProject(whole, { project, platform, home, files });
    const passed = childEnvironment(claudeDirectory ? { ...env, CLAUDE_CONFIG_DIR: claudeDirectory } : env, searchPath, platform);
    const { join } = pathsOf(platform);
    return { env: passed, searchPath, platform, home, files, run, pluginsDirectory: join(claudeDirectory ?? join(home, '.claude'), 'plugins') };
  };
}

export function createWorkbench({ env, platform, home, files, run, now = () => new Date().toISOString() }) {
  const describe = createMachine({ env, platform, home, files, run });

  async function look(project, { again }) {
    const machine = await describe({ again, project });
    const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
    return { machine, node, claude, emberdoor: await locateEmberdoor(machine, claude, project) };
  }

  /** What the window shows: states and versions, no paths. */
  async function inspect(project) {
    const { node, claude, emberdoor } = await look(project, { again: true });
    const show = ({ state, version, reason, enabled, elsewhere, marketplace, plugin, former }) => ({ state, version, reason, enabled, elsewhere, marketplace, plugin, former });
    return { node: show(node), claude: show(claude), emberdoor: show(emberdoor) };
  }

  /**
   * Runs the plugin's own program in the project: `{ refused }` with why it did not, or what it printed. `cwd` is another folder to run
   * it in, for what must not be read from the project; which plugin it is, and whether it is on, is still asked of the project.
   */
  async function ask(project, args, { cwd = project, env: more = {}, timeoutMs = DOCTOR_BUDGET_MS, start = run } = {}) {
    const { machine, node, emberdoor } = await look(project, { again: false });
    const refused = whyNot(emberdoor, node);
    // The names are ours and checked: `whyNot` says `elsewhere` only for a plugin of ours.
    if (refused === 'elsewhere' && emberdoor.former) return { refused: 'elsewhere-former' };
    if (refused === 'elsewhere') return { refused, install: commandOf(installHere(`${emberdoor.plugin}@${emberdoor.marketplace}`)) };
    if (refused) return { refused };
    const result = await start(node.program, [emberdoor.cli, ...args], { cwd, env: { ...machine.env, ...more }, timeoutMs });
    return result.reason ? { refused: UNFINISHED[result.reason] ?? 'failed' } : result;
  }

  async function doctor(project) {
    const result = await ask(project, ['doctor']);
    if (result.refused) return notRun(result.refused, result.install);
    const { stateFolder, ...parsed } = parseDoctor(result);
    return { ...parsed, examined: await examinedBy(files, platform, stateFolder, project), at: now() };
  }

  /** Offline: it reads the delivery file, and asks no platform. */
  async function checkDelivery(project) {
    const result = await ask(project, ['delivery', 'check', '--json']);
    return result.refused ? notChecked(result.refused) : parseCheck(result);
  }

  /** The commands of the delivery engine, for the result of a task and for its record. */
  const delivery = (project, args, options) => ask(project, ['delivery', ...args], options);

  return { inspect, doctor, checkDelivery, delivery, describe };
}
