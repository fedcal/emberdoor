/**
 * What the window can ask of the sessions. Like the others (../commands.mjs) none takes a path, an address or
 * a program name, and none carries an answer: `agents.question` opens a dialog, and the person answers it.
 */
import { CommandError } from '../commands.mjs';

export const AGENT_COMMANDS = Object.freeze(['agents.start', 'agents.send', 'agents.read', 'agents.question', 'agents.interrupt', 'agents.stopAgent', 'agents.end', 'agents.elsewhere']);
const isId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 200;
const idOr = (value, otherwise) => (isId(value) ? value : otherwise);
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);

/** `project()` gives the folder of the project that is open, or null. */
export function createAgentCommands({ desk, project }) {
  if ('answer' in desk) throw new Error('the commands were given the function that answers');
  const here = () => { const path = project(); if (!path) throw new CommandError('no-project'); return path; };
  const one = (request) => ({ session: idOr(request?.session, '') });
  return Object.freeze({
    'agents.start': async (request) => desk.start(here(), { resume: request?.resume === undefined ? null : idOr(request.resume, ''), limitUsd: request?.limitUsd ?? null }),
    'agents.send': async (request) => desk.send(here(), { ...one(request), text: request?.text, agent: request?.agent }),
    'agents.read': async (request) => desk.read(here(), { after: count(request?.after), open: idOr(request?.open, null), textsAfter: count(request?.textsAfter) }),
    'agents.question': async (request) => desk.question(here(), { ...one(request), call: idOr(request?.call, '') }),
    'agents.interrupt': async (request) => desk.interrupt(here(), one(request)),
    'agents.stopAgent': async (request) => desk.stopAgent(here(), { ...one(request), agent: idOr(request?.agent, '') }),
    'agents.end': async (request) => desk.end(here(), one(request)),
    'agents.elsewhere': async () => desk.elsewhere(here()),
  });
}

/** Leaving the app ends the sessions it started, and waits until they are gone. */
export function endBeforeQuit({ app, desk }) {
  let leaving = false;
  app.on('before-quit', (event) => {
    if (desk.aliveCount() === 0) return;
    event.preventDefault();
    if (leaving) return;
    leaving = true;
    desk.endAll().finally(() => { leaving = false; app.quit(); });
  });
}
