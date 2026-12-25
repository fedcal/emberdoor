/**
 * What is kept of a task, read by the program of the plugin (interface 3.12): the app has no reader of its own. The program
 * is accepted only inside the folder where Claude Code keeps its plugins, and the person's Node.js runs it.
 *
 * What it says is a file of the task is looked at once more here: a link on the way there could lead anywhere, so a handoff
 * counts only when its real place is in the folder of the handoffs of that task, in the main checkout.
 */
import path from 'node:path';
import { isObject } from '../../../core/engine/events.mjs';
import { resolveInside } from '../../files.mjs';
import { locateClaude, locateEmberdoor, locateNode } from '../../locate.mjs';
import { runProgram } from '../../tasks/program.mjs';
import { keyOf } from './options.mjs';

const TIMEOUT_MS = 15_000;
const isRow = (one) => isObject(one) && typeof one.file === 'string' && typeof one.valid === 'boolean' && typeof one.readable === 'boolean' && (!one.valid || isObject(one.handoff));

/** `{ node, program, env }`, or null when a piece is not there. */
async function locate(describe, folder) {
  const machine = await describe({ project: folder });
  const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
  const { cli } = await locateEmberdoor(machine, claude, folder);
  if (node.state !== 'found' || !cli) return null;
  const program = await machine.files.resolveInside(machine.pluginsDirectory, path.join(path.dirname(cli), '..', 'scripts', 'task-trace.mjs'));
  return program && { node: node.program, program, env: machine.env };
}

/** The real path of the folder of the task, which has to be the one that is named: a link above it is refused. */
async function placeOf(main, folder) {
  const [root, place] = [await resolveInside(path.dirname(main), main), await resolveInside(main, path.join(main, folder))];
  const isNamed = root !== null && place !== null && path.relative(root, place).split(path.sep).join('/').toLowerCase() === folder.toLowerCase();
  return isNamed ? place : null;
}

/**
 * `readerFor(folder)` gives `(taskId) => handoffs`, the oldest first, only those of the folder that is written: a list of
 * `{ file, valid, readable, handoff }`. It fails when nobody could look: that is never an empty list. The program is looked
 * for once for each reader.
 */
export function createTrace({ describe, mainOf, run = runProgram }) {
  return function readerFor(folder) {
    let found = null;
    async function ask(question) {
      found ??= locate(describe, folder);
      const it = await found.catch((error) => { found = null; throw error; });
      if (!it) { found = null; throw new Error('the program that reads what is kept of a task is not there'); }
      const { code, stdout } = await run(it.node, [it.program], { cwd: folder, env: it.env, timeoutMs: TIMEOUT_MS, input: JSON.stringify(question) });
      const { format, trace } = code === 0 ? JSON.parse(stdout) : {};
      if (format !== 1 || trace?.state !== 'read' || typeof trace.folder !== 'string' || !Array.isArray(trace.handoffs) || !trace.handoffs.every(isRow)) throw new Error('what is kept of the task could not be read');
      return trace;
    }
    return async (taskId) => {
      const [trace, main] = await Promise.all([ask({ ask: 'trace', folder, task: keyOf(taskId) }), mainOf(folder)]);
      const mine = trace.handoffs.filter(({ file }) => file.startsWith(`${trace.folder}/`));
      if (mine.length === 0) return [];
      const place = await placeOf(main, trace.folder);
      return Promise.all(mine.map(async ({ file, valid, readable, handoff }) => {
        const isHere = place !== null && await resolveInside(place, path.join(main, file)) !== null;
        return { file, valid: valid && isHere, readable: readable && isHere, handoff: valid && isHere ? handoff : null };
      }));
    };
  };
}
