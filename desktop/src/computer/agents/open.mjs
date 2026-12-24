/** Finds the person's own Claude Code and starts a session with it, or says in one word why it cannot. */
import { randomUUID } from 'node:crypto';
import { locateClaude } from '../locate.mjs';
import { OLDEST_CLAUDE, startClaudeSession } from './claude-session.mjs';
import { listSessions } from './machine.mjs';

const isRecentEnough = (version) => version.localeCompare(OLDEST_CLAUDE, 'en', { numeric: true }) >= 0;

export const later = (ms, action) => { const timer = setTimeout(action, ms); return () => clearTimeout(timer); };

/** `machine()` describes this computer as the workbench does: the program, and what it may see, come from there. */
export function createClaudeProgram({ machine, spawn, after = later, asksHere = true }) {
  return Object.freeze({
    async begin({ project, ...options }) {
      const here = await machine();
      const claude = await locateClaude(here);
      if (claude.state !== 'found' || !claude.program) return 'no-claude';
      if (!isRecentEnough(claude.version)) return 'old-claude';
      return startClaudeSession({ ...options, program: claude.program, cwd: project, env: here.env, spawn, after, newId: randomUUID, asksHere });
    },
    async list() {
      const here = await machine();
      const claude = await locateClaude(here);
      return claude.program ? listSessions({ run: here.run, program: claude.program, env: here.env, home: here.home }) : null;
    },
  });
}
