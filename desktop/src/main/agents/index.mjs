/** Everything about agents put together, for main.mjs to add to the rest with a few lines. */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { projectKey } from '../../computer/agents/machine.mjs';
import { createClaudeProgram, later } from '../../computer/agents/open.mjs';
import { createAgentCommands } from './commands.mjs';
import { createAgentDialogs } from './confirm.mjs';
import { createDesk } from './desk.mjs';

/** The function that answers a request stays inside the desk: the commands do not have it. */
export function assembleAgents({ machine, project, dialog, window, translate, program = createClaudeProgram({ machine, spawn }), after = later }) {
  const { askPermission, askStart } = createAgentDialogs({ dialog, window, translate });
  const desk = createDesk({ ...program, askStart, askPermission, projectKey, now: Date.now, after, newId: randomUUID });
  return Object.freeze({ desk, commands: createAgentCommands({ desk, project }) });
}
