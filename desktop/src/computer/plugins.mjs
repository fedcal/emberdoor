/**
 * Asks Claude Code which plugins are installed, with its own command and nothing else: `claude plugin list --json`. The
 * app never opens the files of Claude Code, where settings can hold a secret. docs/read-the-plugins.md has the rules.
 */
import { argsOf, isOurSource } from '../core/plugin-actions.mjs';
import { readPlugins } from '../core/plugin-list.mjs';
import { withoutTokens } from '../core/secrets.mjs';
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

/** Claude Code as it is now, in the folder that the list is about, or null. */
async function claudeIn(describe, folder) {
  const machine = await describe({ again: false, project: folder });
  const claude = await locateClaude(machine);
  return claude.state === 'found' && claude.program ? { machine, program: claude.program, cwd: folder ?? machine.home } : null;
}

/** One command of Claude Code in that folder, waited for and never cut off. */
const ask = (claude, args, timeoutMs = 10_000) => claude.machine.run(claude.program, args, { cwd: claude.cwd, env: claude.machine.env, timeoutMs, toEnd: true });

/** What the commands that change a plugin need from this computer. */
const changes = (describe) => ({
  /** Whether `uninstall` of the Claude Code that is installed can keep the data that a plugin saved. */
  async keepsData({ folder }) {
    const claude = await claudeIn(describe, folder);
    if (!claude) return false;
    const { code, stdout } = await ask(claude, ['plugin', 'uninstall', '--help']);
    return code === 0 && stdout.includes('--keep-data');
  },

  /**
   * The names of the marketplaces whose address, as Claude Code lists it, is ours, or null when it gives no list. A name
   * that is listed twice is ours only if each of its entries is.
   */
  async ourMarketplaces({ folder }) {
    const claude = await claudeIn(describe, folder);
    if (!claude) return null;
    const { code, stdout } = await ask(claude, ['plugin', 'marketplace', 'list', '--json']);
    let list = null;
    try { list = JSON.parse(stdout); } catch { /* It is no list. */ }
    if (code !== 0 || !Array.isArray(list)) return null;
    return [...Map.groupBy(list, (entry) => entry?.name)].filter(([, entries]) => entries.every(isOurSource)).map(([name]) => name);
  },

  /**
   * One command that changes a plugin, as `{ code, reason, output }`. It is never cut off: after the time limit nobody waits
   * any more, and it goes on. It is never given `-y`, so what Claude Code wants a person to accept is not accepted.
   */
  async change({ folder, step }) {
    const claude = await claudeIn(describe, folder);
    if (!claude) return { code: null, reason: 'no-claude', output: '' };
    const { code, reason, stdout } = await ask(claude, [...argsOf(step), '--json'], CHANGE_BUDGET_MS);
    return { code, reason, output: withoutTokens(stdout.trim(), '***').slice(-OUTPUT_SHOWN) };
  },
});

/** `describe` answers what the workbench knows of this computer. */
export function createPlugins({ describe, now = () => new Date().toISOString() }) {
  return Object.freeze({
    ...changes(describe),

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
