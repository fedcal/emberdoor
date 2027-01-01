import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';
import { argsOf, canRun, stepsOf, updateAllSteps } from '../../core/plugin-actions.mjs';

/** Each time starts the login shell and Claude Code twice: a page that asks again and again is stopped. */
const SELDOM = { most: 5, within: 60_000 };

/** The steps that the request means, made here from the list that Claude Code gives now: the window only points at one. */
function stepsFor({ act, id, scope }, found) {
  const inProject = found.inProject;
  if (act === 'update-all') return updateAllSteps(found.plugins, inProject);
  const all = act === 'refresh'
    ? updateAllSteps(found.plugins, inProject).filter((step) => step.act === 'refresh')
    : found.plugins.flatMap((plugin) => Object.values(stepsOf(plugin)).filter((step) => canRun(step, plugin, inProject)));
  return all.filter((step) => step.act === act && step.id === id && (step.scope ?? null) === (scope ?? null)).slice(0, 1);
}

const marketplaceOf = ({ id }) => id.slice(id.lastIndexOf('@') + 1);
/** One line of the dialog for each command, with where it takes effect. */
const lineOf = (step) => [`confirm.plugins.${step.scope ?? 'marketplace'}`, { command: ['claude', ...argsOf(step), '--json'].join(' ') }];

export function commands({ project, plugins, askToConfirm }) {
  const read = limited(plugins.read, SELDOM);
  let running = false;

  /** One yes, one action; "update all" is one yes for the commands that the dialog lists, and stops at the first that fails. */
  async function run(request, folder) {
    const before = await plugins.read({ folder });
    const steps = before.state === 'read' ? stepsFor(request ?? {}, before) : [];
    if (steps.length === 0) throw new CommandError('plugin-step');
    const ours = await plugins.ourMarketplaces({ folder });
    // Taking a plugin away brings no code, whatever its marketplace is now.
    if (steps.some((step) => step.act !== 'remove' && !ours.includes(marketplaceOf(step)))) throw new CommandError('plugin-source');
    const yes = await askToConfirm({ title: ['confirm.plugins.title'], lines: [...steps.map(lineOf), ['confirm.plugins.restart']], button: ['confirm.plugins.button'] });
    if (!yes) return { ran: false };
    if (project.folder() !== folder) throw new CommandError('other-project');
    const results = [];
    for (const step of steps) {
      const result = await plugins.change({ folder, step });
      results.push({ command: ['claude', ...argsOf(step), '--json'].join(' '), ...result });
      if (result.code !== 0) break;
    }
    // The list is read again: what a command said is not taken for what is there now.
    return { ran: true, results, found: await plugins.read({ folder }) };
  }

  return {
    'plugins.run': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      if (running) throw new CommandError('busy');
      running = true;
      try { return plainAll(await run(request, folder)); } finally { running = false; }
    },
    /** For the project that the page shows, or for none. Nothing that the window says goes into the command. */
    'plugins.look': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      const signal = project.left();
      const found = await read({ folder, signal });
      if (signal.aborted) throw new CommandError('other-project');
      return plainAll(found);
    },
  };
}
