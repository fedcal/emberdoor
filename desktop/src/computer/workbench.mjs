/**
 * What the app does with the programs on this computer: look for them, and run `emberdoor doctor` and `emberdoor delivery check`.
 * The CLI that runs is the installed plugin's, never a copy inside the project being looked at.
 */
import { notChecked, parseCheck } from '../core/delivery-check.mjs';
import { isNewEnough } from '../core/emberdoor-version.mjs';
import { visible } from '../core/plain.mjs';
import { childEnvironment, pathsOf, readShell } from './environment.mjs';
import { parseDoctor } from '../core/doctor-output.mjs';
import { locateClaude, locateEmberdoor, locateNode } from './locate.mjs';

const DOCTOR_BUDGET_MS = 60_000;
const notRun = (reason) => ({ verdict: 'not-run', reason, checks: [], unparsed: [], examined: null, at: null });
/** Why a started program gave no result; anything else means that it never started. */
const UNFINISHED = { timeout: 'timeout', ERR_CHILD_PROCESS_STDIO_MAXBUFFER: 'too-much', stopped: 'stopped' };

/** Why the plugin's program is not started, or null. What Claude Code does not run, or did not get from us, this app does not run either. */
function whyNot(emberdoor, node) {
  if (emberdoor.state !== 'found') return emberdoor.reason === 'cannot-ask' ? 'cannot-ask' : 'emberdoor';
  if (!emberdoor.enabled) return 'disabled';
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

export function createWorkbench({ env, platform, home, files, run, now = () => new Date().toISOString() }) {
  let shell = null;

  /** The login shell can take seconds, so it is asked when the person looks for programs, and remembered. */
  async function describeMachine({ again }) {
    if (again || !shell) shell = await readShell({ env, platform, home, run });
    const { searchPath, claudeDirectory } = shell;
    const { join } = pathsOf(platform);
    const passed = childEnvironment(claudeDirectory ? { ...env, CLAUDE_CONFIG_DIR: claudeDirectory } : env, searchPath, platform);
    return { env: passed, searchPath, platform, home, files, run, pluginsDirectory: join(claudeDirectory ?? join(home, '.claude'), 'plugins') };
  }

  async function look(project, { again }) {
    const machine = await describeMachine({ again });
    const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
    return { machine, node, claude, emberdoor: await locateEmberdoor(machine, claude, project) };
  }

  /** What the window shows: states and versions, no paths. */
  async function inspect(project) {
    const { node, claude, emberdoor } = await look(project, { again: true });
    const show = ({ state, version, reason, enabled, marketplace, plugin, former }) => ({ state, version, reason, enabled, marketplace, plugin, former });
    return { node: show(node), claude: show(claude), emberdoor: show(emberdoor) };
  }

  /** Runs the plugin's own program in the project: `{ refused }` with why it did not, or what it printed. */
  async function ask(project, args) {
    const { machine, node, emberdoor } = await look(project, { again: false });
    const refused = whyNot(emberdoor, node);
    if (refused) return { refused };
    const result = await run(node.program, [emberdoor.cli, ...args], { cwd: project, env: machine.env, timeoutMs: DOCTOR_BUDGET_MS });
    return result.reason ? { refused: UNFINISHED[result.reason] ?? 'failed' } : result;
  }

  async function doctor(project) {
    const result = await ask(project, ['doctor']);
    if (result.refused) return notRun(result.refused);
    const { stateFolder, ...parsed } = parseDoctor(result);
    return { ...parsed, examined: await examinedBy(files, platform, stateFolder, project), at: now() };
  }

  /** Offline: it reads the delivery file, and asks no platform. */
  async function checkDelivery(project) {
    const result = await ask(project, ['delivery', 'check', '--json']);
    return result.refused ? notChecked(result.refused) : parseCheck(result);
  }

  return { inspect, doctor, checkDelivery, describe: () => describeMachine({ again: false }) };
}
