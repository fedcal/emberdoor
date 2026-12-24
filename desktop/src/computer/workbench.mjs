/**
 * What the app does with the programs on this computer: look for them, and run `foundry doctor`.
 * The CLI that runs is the installed plugin's, never a copy inside the project being looked at.
 */
import path from 'node:path';
import { isNewEnough } from '../core/foundry-version.mjs';
import { PRODUCT } from '../core/identity.mjs';
import { visible } from '../core/plain.mjs';
import { childEnvironment, readShell } from './environment.mjs';
import { parseDoctor } from '../core/doctor-output.mjs';
import { locateClaude, locateFoundry, locateNode } from './locate.mjs';

const DOCTOR_BUDGET_MS = 60_000;
const notRun = (reason) => ({ verdict: 'not-run', reason, checks: [], unparsed: [], examined: null, at: null });
/** Why a started program gave no result; anything else means that it never started. */
const UNFINISHED = { timeout: 'timeout', ERR_CHILD_PROCESS_STDIO_MAXBUFFER: 'too-much', stopped: 'stopped' };

export function createWorkbench({ env, platform, home, files, run, now = () => new Date().toISOString() }) {
  let shell = null;

  /** The login shell can take seconds, so it is asked when the person looks for programs, and remembered. */
  async function describeMachine({ again }) {
    if (again || !shell) shell = await readShell({ env, platform, home, run });
    const { searchPath, claudeDirectory } = shell;
    const passed = childEnvironment(claudeDirectory ? { ...env, CLAUDE_CONFIG_DIR: claudeDirectory } : env, searchPath, platform);
    return { env: passed, searchPath, platform, home, files, run, pluginsDirectory: path.join(claudeDirectory ?? path.join(home, '.claude'), 'plugins') };
  }

  async function look(project, { again }) {
    const machine = await describeMachine({ again });
    const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
    return { machine, node, claude, foundry: await locateFoundry(machine, claude, project) };
  }

  /** What the window shows: states and versions, no paths. */
  async function inspect(project) {
    const { node, claude, foundry } = await look(project, { again: true });
    const show = ({ state, version, reason, enabled, marketplace }) => ({ state, version, reason, enabled, marketplace });
    return { node: show(node), claude: show(claude), foundry: show(foundry) };
  }

  /** The checks look at the nearest folder with the product or Git in it, which may not be the one that is open. */
  async function examinedBy(stateFolder, project) {
    if (!stateFolder || !path.isAbsolute(stateFolder)) return null;
    const folder = path.dirname(stateFolder);
    return { folder: visible(folder), here: await files.samePlace(folder, project) };
  }

  async function doctor(project) {
    const { machine, node, foundry } = await look(project, { again: false });
    if (foundry.state !== 'found') return notRun(foundry.reason === 'cannot-ask' ? 'cannot-ask' : 'foundry');
    // What Claude Code does not run, or did not get from us, this app does not run either.
    if (!foundry.enabled) return notRun('disabled');
    if (foundry.marketplace !== PRODUCT.marketplace) return notRun('other-marketplace');
    if (!isNewEnough(foundry.version)) return notRun('too-old');
    if (node.state !== 'found') return notRun(node.state === 'old' ? 'node-old' : 'node');
    const result = await run(node.program, [foundry.cli, 'doctor'], { cwd: project, env: machine.env, timeoutMs: DOCTOR_BUDGET_MS });
    if (result.reason) return notRun(UNFINISHED[result.reason] ?? 'failed');
    const { stateFolder, ...parsed } = parseDoctor(result);
    return { ...parsed, examined: await examinedBy(stateFolder, project), at: now() };
  }

  return { inspect, doctor };
}
