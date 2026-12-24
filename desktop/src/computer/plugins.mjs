/**
 * Asks Claude Code which plugins are installed, with its own command and nothing else: `claude plugin list --json`. The
 * app never opens the files of Claude Code, where settings can hold a secret. docs/read-the-plugins.md has the rules.
 */
import { readPlugins } from '../core/plugin-list.mjs';
import { askForPlugins, locateClaude } from './locate.mjs';

/** Why a program that was started gave no list; anything else means that it never started. */
const UNFINISHED = { timeout: 'timeout', ERR_CHILD_PROCESS_STDIO_MAXBUFFER: 'too-much', stopped: 'stopped' };

/** Why there is no list. What Claude Code printed is not used: only its code, and whether the answer has a known form. */
function whyNoList({ code, reason }) {
  if (reason) return UNFINISHED[reason] ?? 'failed';
  return code === 0 ? 'odd' : 'refused';
}

/** The folders of the installations that are the folder asked about, which can be written in more than one way. */
async function sameFolders(list, folder, files) {
  const named = [...new Set(list.map((one) => one?.projectPath).filter((one) => typeof one === 'string'))];
  const same = await Promise.all(named.map((one) => files.samePlace(one, folder)));
  return new Set(named.filter((_, i) => same[i]));
}

/** `describe` answers what the workbench knows of this computer. */
export function createPlugins({ describe, now = () => new Date().toISOString() }) {
  return Object.freeze({
    /** `folder` is the open project, or null: then it is asked at home. What is on depends on the folder. */
    async read({ folder, signal }) {
      const machine = await describe({ again: true });
      const claude = await locateClaude(machine);
      const about = { claude: claude.version ?? null, inProject: folder !== null, at: now() };
      const unknown = (reason) => ({ ...about, state: 'unknown', reason, plugins: [], unreadable: 0 });
      if (claude.state !== 'found') return unknown(claude.state === 'absent' ? 'no-claude' : 'silent');
      if (!claude.program) return unknown('cannot-ask');
      const place = folder ?? machine.home;
      const asked = await askForPlugins(machine, claude.program, place, signal);
      if (!asked.list) return unknown(whyNoList(asked));
      const here = await sameFolders(asked.list, place, machine.files);
      const found = readPlugins(asked.list, (one) => here.has(one));
      return found ? { ...about, state: 'read', reason: null, ...found } : unknown('odd');
    },
  });
}
