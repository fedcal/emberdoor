import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll, visible } from '../../core/plain.mjs';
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
const commandLine = (step) => ['claude', ...argsOf(step), '--json'].join(' ');
/** One line of the dialog for each command, with where it takes effect. */
const lineOf = (step) => [`confirm.plugins.${step.scope ?? 'marketplace'}`, { command: commandLine(step) }];
/** A dialog lists at most this many commands, each in full; what is over gets a dialog of its own, with its own yes. */
const GROUP = 18;
const groupsOf = (steps) => Array.from({ length: Math.ceil(steps.length / GROUP) }, (_, i) => steps.slice(i * GROUP, (i + 1) * GROUP));
const IN_PROJECT = ['project', 'local'];

/** The steps of the request and why they may not run, from what Claude Code says at this moment. */
async function plan(plugins, request, folder, reading) {
  const found = await reading({ folder });
  const asked = found.state === 'read' ? stepsFor(request, found) : [];
  const keeps = asked.some(({ act }) => act === 'remove') && await plugins.keepsData({ folder });
  const steps = asked.map((step) => (step.act === 'remove' ? { ...step, keep: keeps } : step));
  if (steps.length === 0) return { steps, refused: 'plugin-step' };
  // Taking a plugin away brings no code, whatever its marketplace is now.
  const bringing = steps.filter(({ act }) => act !== 'remove');
  const ours = bringing.length > 0 ? await plugins.ourMarketplaces({ folder }) : [];
  if (ours === null) return { steps, refused: 'plugin-unchecked' };
  return { steps, refused: bringing.every((step) => ours.includes(marketplaceOf(step))) ? null : 'plugin-source' };
}

const question = (folder, group) => ({
  title: group.some(({ scope }) => IN_PROJECT.includes(scope)) ? ['confirm.plugins.title.project', { name: path.basename(folder) }] : ['confirm.plugins.title'],
  lines: [...group.map(lineOf), ...(group.some(({ act, keep }) => act === 'remove' && !keep) ? [['confirm.plugins.data']] : []), ['confirm.plugins.restart']],
  button: ['confirm.plugins.button'],
});

/**
 * One yes for the commands that a dialog lists, and they stop at the first that fails. After each yes the list and the
 * addresses are read again: a dialog can stay open for hours, and anything that is not as it was shown is refused.
 */
async function runAll({ project, plugins, askToConfirm, first }, request, folder) {
  const shown = await plan(plugins, request ?? {}, folder, first);
  if (shown.refused) throw new CommandError(shown.refused);
  const results = [];
  let outcome = null;
  for (const group of groupsOf(shown.steps)) {
    if (!await askToConfirm(question(folder, group))) { outcome = 'cancelled'; break; }
    // After a first dialog, what already ran is still told and noted: only a request of which nothing ran is refused as a whole.
    if (project.folder() !== folder) {
      if (results.length === 0) throw new CommandError('other-project');
      outcome = 'other-project';
      break;
    }
    const now = await plan(plugins, request, folder, plugins.read);
    const changed = now.refused ?? (JSON.stringify(now.steps) === JSON.stringify(shown.steps) ? null : 'plugin-step');
    if (changed) {
      if (results.length === 0) throw new CommandError(changed);
      // Such as a first group that brought in one more plugin: nothing failed, and the rest did not run.
      outcome = 'part-done';
      break;
    }
    for (const step of group) {
      let result;
      try { result = await plugins.change({ folder, step }); } catch (error) {
        // The example was opened under the dialog.
        if (!(error instanceof CommandError) || results.length === 0) throw error;
        outcome = error.message;
        break;
      }
      results.push({ command: commandLine(step), ...result });
      if (result.code !== 0) { outcome = result.reason === 'timeout' ? 'timeout' : 'failed'; break; }
    }
    if (outcome) break;
  }
  if (results.length === 0) return { ran: false, outcome };
  const told = { ran: true, results, notRun: shown.steps.slice(results.length).map(commandLine), ...(outcome && { outcome }) };
  // The list is read again: what a command said is not taken for what is there now. Not for a project that was left.
  return project.folder() === folder ? { ...told, found: await plugins.read({ folder }) } : told;
}

export function commands({ project, plugins, askToConfirm }) {
  const read = limited(plugins.read, SELDOM);
  /** The reading that comes before a dialog is limited too: a page could ask for one again and again. */
  const first = limited(plugins.read, SELDOM);
  const run = (request, folder) => runAll({ project, plugins, askToConfirm, first }, request, folder);
  let running = false;

  return {
    'plugins.run': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      if (running) throw new CommandError('busy');
      running = true;
      try {
        const { results, ...rest } = await run(request, folder);
        // What a program printed keeps its length: the rest is cleaned as every name is.
        return { ...plainAll(rest), ...(results && { results: results.map(({ output, ...result }) => ({ ...plainAll(result), output: visible(output) })) }) };
      } finally { running = false; }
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
