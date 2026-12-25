/**
 * Asks the installed plugin what is kept of a task, with its own program and the person's Node.js (interface 3.12 of
 * docs/requirements/app-tasks-interfaces.md). The app opens none of those files: the text that a page shows is the one that
 * the program has just checked, so there is no moment between the check and the reading.
 *
 *   read(folder, key)     a trace as core/engine/handoffs.mjs reads it, or `{ state: 'not-read', reason }`
 */
import { pathsOf } from '../environment.mjs';
import { locateClaude, locateEmberdoor, locateNode } from '../locate.mjs';
import { runProgram } from '../tasks/program.mjs';
import { whyNot } from '../workbench.mjs';
import { notRead, readTrace } from '../../core/engine/handoffs.mjs';

const BUDGET_MS = 30_000;
const NODE = Object.freeze(['node', 'node-old']);

/** The program beside the one that was found, or null in a version that does not have it yet. */
function readerBeside(machine, cli) {
  const { dirname, join } = pathsOf(machine.platform);
  return machine.files.resolveInside(machine.pluginsDirectory, join(dirname(dirname(cli)), 'scripts', 'task-trace.mjs'));
}

export function createHandoffFiles({ workbench }, startProgram = runProgram) {
  return Object.freeze({
    async read(folder, key) {
      const machine = await workbench.describe({ project: folder });
      const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
      const plugin = await locateEmberdoor(machine, claude, folder);
      const refused = whyNot(plugin, node);
      if (refused) return notRead(NODE.includes(refused) ? 'node' : refused === 'claude-late' ? 'late' : 'plugin');
      const reader = await readerBeside(machine, plugin.cli);
      if (!reader) return notRead('plugin');
      const input = JSON.stringify({ ask: 'trace', folder, task: key });
      return readTrace(await startProgram(node.program, [reader], { cwd: machine.home, env: machine.env, timeoutMs: BUDGET_MS, input }), key);
    },
  });
}
