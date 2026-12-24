/**
 * What the app does with the programs on this computer: look for them, and run `emberdoor doctor`.
 * The CLI that runs is the installed plugin's, never a copy inside the project being looked at.
 */
import path from 'node:path';
import { childEnvironment, resolveSearchPath } from './environment.mjs';
import { parseDoctor } from '../core/doctor-output.mjs';
import { locateClaude, locateEmberdoor, locateNode } from './locate.mjs';

const DOCTOR_BUDGET_MS = 60_000;

export function createWorkbench({ env, platform, home, files, run }) {
  async function describeMachine() {
    const searchPath = await resolveSearchPath({ env, platform, home, run });
    const pluginsDirectory = path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'plugins');
    return { env: childEnvironment(env, searchPath), searchPath, platform, home, files, run, pluginsDirectory };
  }

  async function look(project) {
    const machine = await describeMachine();
    const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
    return { machine, node, claude, emberdoor: await locateEmberdoor(machine, claude, project) };
  }

  /** What the window shows: states and versions, no paths. */
  async function inspect(project) {
    const { node, claude, emberdoor } = await look(project);
    const show = ({ state, version, reason, enabled }) => ({ state, version, reason, enabled });
    return { node: show(node), claude: show(claude), emberdoor: show(emberdoor) };
  }

  async function doctor(project) {
    const { machine, node, emberdoor } = await look(project);
    if (emberdoor.state !== 'found') return { verdict: 'not-run', reason: 'emberdoor', checks: [], unparsed: [] };
    if (node.state !== 'found') return { verdict: 'not-run', reason: 'node', checks: [], unparsed: [] };
    const result = await run(node.program, [emberdoor.cli, 'doctor'], { cwd: project, env: machine.env, timeoutMs: DOCTOR_BUDGET_MS });
    if (result.reason) return { verdict: 'not-run', reason: result.reason === 'timeout' ? 'timeout' : 'failed', checks: [], unparsed: [] };
    return parseDoctor(result);
  }

  return { inspect, doctor };
}
