/**
 * Who a task needs, asked of the program of the plugin (interface 1.4): one JSON object in, one out. The app imports
 * nothing from a plugin. The program is accepted only inside the folder where Claude Code keeps its plugins, the person's
 * Node.js runs it, and it runs in the folder of the project, because which plugins are on depends on it.
 */
import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { isObject } from '../../core/engine/events.mjs';
import { locateClaude, locateEmberdoor, locateNode } from '../locate.mjs';
import { runProgram } from '../tasks/program.mjs';

const TIMEOUT_MS = 20_000;
/** 0: ready. 1: a good answer, and the team is not ready. 2 is a `problem`. */
const ANSWERED = [0, 1];

async function locate(describe, folder) {
  const machine = await describe({ project: folder });
  const [node, claude] = await Promise.all([locateNode(machine), locateClaude(machine)]);
  const { cli } = await locateEmberdoor(machine, claude, folder);
  if (node.state !== 'found' || !cli) return null;
  const program = await machine.files.resolveInside(machine.pluginsDirectory, path.join(path.dirname(cli), '..', 'scripts', 'task-team.mjs'));
  return program && { node: node.program, program, env: machine.env };
}

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

const isProposal = (answer) => isObject(answer.proposal) && Array.isArray(answer.proposal.agents) && isObject(answer.check) && (answer.change === null || isObject(answer.change));

/** `ask(folder, question)` gives the answer, or throws `team-no-program` or `team-no-answer`. */
export function createTeamProgram({ describe, run = runProgram }) {
  return async function ask(folder, question) {
    const it = await locate(describe, folder);
    if (!it) throw new CommandError('team-no-program');
    const { code, stdout } = await run(it.node, [it.program], { cwd: folder, env: it.env, timeoutMs: TIMEOUT_MS, input: JSON.stringify(question) });
    const answer = ANSWERED.includes(code) ? parsed(stdout) : null;
    const isGood = answer?.format === 1 && (question.ask === 'proposal' ? isProposal(answer) : Array.isArray(answer.agents));
    if (!isGood) throw new CommandError('team-no-answer');
    return answer;
  };
}
