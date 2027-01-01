/**
 * The commands of Claude Code that change a plugin of ours: made here and nowhere else, from a closed list, as the arguments
 * of a program and never as the text of a shell. The page shows them to be copied; the computer's side runs one of them only
 * after a yes (src/parts/plugins/computer.mjs), and asks this same file which ones there are.
 */
import { FORMER, PRODUCT } from './identity.mjs';

const VERBS = Object.freeze({
  install: ['plugin', 'install'], enable: ['plugin', 'enable'], disable: ['plugin', 'disable'],
  update: ['plugin', 'update'], remove: ['plugin', 'uninstall'], refresh: ['plugin', 'marketplace', 'update'],
});
/** What the app runs itself. Switching a plugin off takes its protections away, so that one is only copied. */
const RUNNABLE = Object.freeze(['install', 'enable', 'update', 'remove', 'refresh']);
/** Where the marketplaces of our name come from: one from anywhere else can hold anybody's code under our names. */
const SOURCES = [PRODUCT.source, FORMER.source].map((address) => new URL(address).pathname.slice(1).toLowerCase());

export const idOf = ({ name, marketplace }) => `${name}@${marketplace}`;
export const argsOf = ({ act, id, scope, keep }) => [...VERBS[act], id, ...(scope ? ['--scope', scope] : []), ...(keep ? ['--keep-data'] : [])];
export const commandOf = (step) => ['claude', ...argsOf(step)].join(' ');
/** Installing for this project and for this person only: nothing that the people who share the project would see. */
export const installHere = (id) => ({ act: 'install', id, scope: 'local', elsewhere: false });

/**
 * What can be done with one of ours, each `{ act, id, scope, elsewhere }` or absent. `elsewhere` is a command for another
 * folder: it is only copied, and run there.
 */
export function stepsOf(plugin) {
  const { ours, former, state, scope, origin, foreign = false } = plugin;
  if (!ours) return {};
  const id = idOf(plugin);
  const elsewhere = state === 'elsewhere' || foreign;
  const step = (act, more) => ({ act, id, scope, elsewhere, ...more });
  const turn = { on: 'disable', off: 'enable' }[state];
  return {
    ...(state === 'elsewhere' && !former && { install: installHere(id) }),
    ...(turn && { turn: step(turn) }),
    ...(!former && origin === 'marketplace' && { update: step('update') }),
    // The data that a plugin saved stay: the same for the button and for what is copied.
    remove: step('remove', { keep: true }),
  };
}

/**
 * Whether the app runs this one itself. A command for a project needs that project open; and of a plugin read from a folder
 * on this computer the app only takes away, because what the folder holds is not what was published.
 */
export function canRun(step, { origin }, inProject) {
  if (!RUNNABLE.includes(step.act) || step.elsewhere || !step.scope) return false;
  if (origin === 'folder' && step.act !== 'remove') return false;
  return origin !== 'session' && (step.scope === 'user' || inProject);
}

const once = (all) => [...new Set(all)];
const published = (plugins) => plugins.filter(({ ours, origin }) => ours && origin === 'marketplace');

/** Asking each marketplace of ours for what is new: it comes before any update. */
export const refreshSteps = (plugins) => once(published(plugins).filter(({ state, foreign }) => state !== 'elsewhere' && !foreign).map(({ marketplace }) => marketplace))
  .map((marketplace) => ({ act: 'refresh', id: marketplace, scope: null, elsewhere: false }));

/** "Update all": the single commands, in this order, and no other. */
export function updateAllSteps(plugins, inProject) {
  const updates = published(plugins).map((plugin) => ({ plugin, step: stepsOf(plugin).update }))
    .filter(({ plugin, step }) => step && canRun(step, plugin, inProject)).map(({ step }) => step);
  return updates.length > 0 ? [...refreshSteps(plugins), ...updates] : [];
}

/** Whether `claude plugin marketplace list --json` gives this entry an address of ours. */
export function isOurSource(entry) {
  // A reference can name what a stranger wrote, such as the one of a pull request in our repository.
  if (entry?.ref) return false;
  const address = entry?.source === 'github' ? entry.repo : entry?.source === 'git' ? /^(?:https:\/\/github\.com\/|git@github\.com:)(.+?)(?:\.git)?\/?$/i.exec(entry.url ?? '')?.[1] : null;
  return typeof address === 'string' && SOURCES.includes(address.toLowerCase());
}
