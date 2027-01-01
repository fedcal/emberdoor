/**
 * Asks Claude Code which plugins are installed, with its own command and nothing else: `claude plugin list --json`. The
 * app never opens the files of Claude Code, where settings can hold a secret. docs/read-the-plugins.md has the rules.
 */
import { argsOf, isOurSource } from '../core/plugin-actions.mjs';
import { readPlugins } from '../core/plugin-list.mjs';
import { askForPlugins, hereIn, locateClaude } from './locate.mjs';

/** Why a program that was started gave no list; anything else means that it never started. */
const UNFINISHED = { timeout: 'timeout', ERR_CHILD_PROCESS_STDIO_MAXBUFFER: 'too-much', stopped: 'stopped' };

/** Why there is no list. What Claude Code printed is not used: only its code, and whether the answer has a known form. */
function whyNoList({ code, reason }) {
  if (reason) return UNFINISHED[reason] ?? 'failed';
  return code === 0 ? 'odd' : 'refused';
}

/** What a command that changes a plugin may take: the marketplace is asked over the network. */
const CHANGE_BUDGET_MS = 120_000;
const OUTPUT_SHOWN = 2_000;

/** `describe` answers what the workbench knows of this computer. */
export function createPlugins({ describe, now = () => new Date().toISOString() }) {
  /** Claude Code as it is now, in the folder that the list is about, or null. */
  async function claudeIn(folder) {
    const machine = await describe({ again: false, project: folder });
    const claude = await locateClaude(machine);
    return claude.state === 'found' && claude.program ? { machine, program: claude.program, cwd: folder ?? machine.home } : null;
  }

  return Object.freeze({
    /** The names of the marketplaces whose address, as Claude Code lists it, is ours. */
    async ourMarketplaces({ folder }) {
      const claude = await claudeIn(folder);
      if (!claude) return [];
      const { code, stdout } = await claude.machine.run(claude.program, ['plugin', 'marketplace', 'list', '--json'], { cwd: claude.cwd, env: claude.machine.env, timeoutMs: 10_000, toEnd: true });
      let list = null;
      try { list = JSON.parse(stdout); } catch { /* It is no list: then none is ours. */ }
      return code === 0 && Array.isArray(list) ? list.filter(isOurSource).map(({ name }) => name) : [];
    },

    /**
     * One command that changes a plugin, as `{ code, reason, output }`. It is never cut off: after the time limit nobody waits
     * any more, and it goes on. It is never given `-y`, so what Claude Code wants a person to accept is not accepted.
     */
    async change({ folder, step }) {
      const claude = await claudeIn(folder);
      if (!claude) return { code: null, reason: 'no-claude', output: '' };
      const { code, reason, stdout } = await claude.machine.run(claude.program, [...argsOf(step), '--json'], { cwd: claude.cwd, env: claude.machine.env, timeoutMs: CHANGE_BUDGET_MS, toEnd: true });
      return { code, reason, output: stdout.trim().slice(-OUTPUT_SHOWN) };
    },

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
