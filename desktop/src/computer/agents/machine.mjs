/** What the desk needs from this computer: the list of the sessions, and a mark for each project. */
import { createHash } from 'node:crypto';
import { readSessionList } from '../../core/agents/session-list.mjs';

const LIST_BUDGET_MS = 10_000;

/** The same project has the same mark, and the mark does not say which project it is. */
export const projectKey = (path) => createHash('sha256').update(path).digest('hex').slice(0, 16);

/** Asked from the person's own folder: a project does not take part in the answer. Null when it is not known. */
export async function listSessions({ run, program, env, home }) {
  const { code, stdout } = await run(program, ['agents', '--json', '--all'], { cwd: home, env, timeoutMs: LIST_BUDGET_MS });
  return code === 0 ? readSessionList(stdout) : null;
}
