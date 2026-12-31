/**
 * The departments, and which are on for the open project. The program of the plugin says it: it is asked for a team with
 * nothing known, whose answer has every department. This part changes nothing: a department is switched with the command
 * of Claude Code that the person runs.
 */
import os from 'node:os';
import { createTeamProgram } from '../../computer/engine/team-program.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';

const SELDOM = { most: 10, within: 60_000 };

export function commands(given, adapters = {}) {
  const { project } = given;
  const ask = adapters.ask ?? createTeamProgram({ describe: (about) => given.workbench.describe(about) });

  const read = async (request) => {
    const folder = project.folder();
    if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
    const answer = await ask(folder ?? os.homedir(), { ask: 'proposal', facts: { touches: {} }, choice: null });
    if (project.folder() !== folder) throw new CommandError('other-project');
    return plainAll({
      departments: answer.proposal.departments.map(({ department, room, status, state, agents }) => ({ department, room, status, state, agents })),
    });
  };

  return { 'departments.read': limited(read, SELDOM) };
}
