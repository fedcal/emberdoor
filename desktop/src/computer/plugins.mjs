/**
 * Asks Claude Code which plugins are installed, with its own command and nothing else: `claude plugin list --json`. The
 * app never opens the files of Claude Code, where settings can hold a secret. docs/read-the-plugins.md has the rules.
 */
import { readPlugins } from '../core/plugin-list.mjs';
import { askForPlugins, hereIn, locateClaude } from './locate.mjs';

/** Why a program that was started gave no list; anything else means that it never started. */
const UNFINISHED = { timeout: 'timeout', ERR_CHILD_PROCESS_STDIO_MAXBUFFER: 'too-much', stopped: 'stopped' };

/** Why there is no list. What Claude Code printed is not used: only its code, and whether the answer has a known form. */
function whyNoList({ code, reason }) {
  if (reason) return UNFINISHED[reason] ?? 'failed';
  return code === 0 ? 'odd' : 'refused';
}

/** `describe` answers what the workbench knows of this computer. */
export function createPlugins({ describe, now = () => new Date().toISOString() }) {
  return Object.freeze({
    /**
     * `folder` is the open project, or null: then it is asked at home. What is on depends on the folder. When `signal` is
     * raised, the login shell is stopped, Claude Code comes to its end with nobody waiting, and nothing else is started.
     */
    async read({ folder, signal }) {
      const machine = { ...await describe({ again: true, project: folder, signal }), signal };
      const claude = await locateClaude(machine);
      const about = { claude: claude.version ?? null, inProject: folder !== null, at: now() };
      const unknown = (reason) => ({ ...about, state: 'unknown', reason, plugins: [], unreadable: 0 });
      if (claude.state === 'absent') return unknown('no-claude');
      if (claude.state !== 'found') return unknown(claude.reason === 'timeout' ? 'timeout' : 'silent');
      if (!claude.program) return unknown('cannot-ask');
      const place = folder ?? machine.home;
      const asked = await askForPlugins(machine, claude.program, place, signal);
      if (!asked.list) return unknown(whyNoList(asked));
      const found = readPlugins(asked.list, await hereIn(asked.list, place, machine.files));
      return found ? { ...about, state: 'read', reason: null, ...found } : unknown('odd');
    },
  });
}
