/**
 * What `claude plugin list --json` says, made into what the page shows. The form is the documented one
 * (code.claude.com/docs/en/plugins/cli-reference, "JSON output", read on 24 December 2026): an array with one object for
 * each installation, where `id`, `version`, `scope`, `enabled` and `installPath` are always present.
 *
 * Folders, the servers of a plugin and the texts of its errors stay here: they can hold a name of a client or a secret.
 */
import { FORMER, MARKETPLACES, PRODUCT } from './identity.mjs';
import { commandOf, idOf, refreshSteps, stepsOf } from './plugin-actions.mjs';
import { chooseInstall, isElsewhere, stateOf } from './plugin-state.mjs';
import { compareVersions, isVersion } from './update/version.mjs';

/** What stands in place of a marketplace for a plugin that was not installed from one. */
const NO_MARKETPLACE = Object.freeze({ inline: 'session', 'skills-dir': 'skills', synced: 'account', builtin: 'builtin' });
/** The scopes that a command can name. */
const SCOPES = ['user', 'project', 'local'];
const IN_PROJECT = ['project', 'local'];
/** The names we have published, with the marketplaces each can come from: the same pairs as in src/computer/locate.mjs. */
const FAMILIES = Object.freeze([
  { prefix: `${PRODUCT.command}-`, former: false, marketplaces: MARKETPLACES },
  { prefix: `${FORMER.command}-`, former: true, marketplaces: [FORMER.marketplace] },
]);
/** What follows the prefix. So strict because the name goes into a command that a person copies. */
const SUFFIX = /^[a-z]{1,30}$/;

const isText = (value) => typeof value === 'string' && value !== '';
/** `name@marketplace`, with no space and not too long: anybody chooses these names, and one could be read as a sentence of the app. */
const ID = /^\S{1,100}@[^\s@]{1,100}$/u;
const isEntry = (one) => typeof one === 'object' && one !== null && ID.test(isText(one.id) ? one.id : '')
  && typeof one.version === 'string' && isText(one.scope);

/** The scope or the plugin of a name such as `@acme/formatter@tools` can have an `@` too: the last one divides. */
function namesOf(id) {
  const at = id.lastIndexOf('@');
  return { name: id.slice(0, at), place: id.slice(at + 1) };
}

/** A name as a person reads it in a hurry. */
const inShort = (name) => name.toLowerCase().replace(/[-_]/g, '');
/** The earlier name is a common word, so of that one only the name of the plugin itself counts. */
const isAlike = (name) => inShort(name).startsWith(inShort(PRODUCT.command)) || inShort(name) === inShort(FORMER.plugin);

/** Anybody can give a marketplace our name, so `ours` is a hint and no proof. `alike` has a name like ours and is not one of ours. */
function familyOf(name, marketplace) {
  const family = FAMILIES.find(({ prefix, marketplaces }) => name.startsWith(prefix) && SUFFIX.test(name.slice(prefix.length)) && marketplaces.includes(marketplace));
  if (family) return { ours: true, alike: false, former: family.former };
  return { ours: false, alike: isAlike(name), former: false };
}

const versionOf = ({ version, readFromFolder, folderVersion }) => {
  const used = readFromFolder && isText(folderVersion) ? folderVersion : version;
  return used === '' || used === 'unknown' ? null : used;
};
/** The three numbers at the beginning, when there are any: Claude Code can write a commit after them. */
const numbersOf = (version) => { const [numbers] = /^[\d.]+(?=[-+]|$)/.exec(version ?? '') ?? []; return isVersion(numbers) ? numbers : null; };

/**
 * The newest version that any plugin of ours has on this computer. They are published together, with one number, so it
 * exists for each of them. The list of Claude Code says nothing of what a marketplace offers for an installed plugin.
 */
function newestOf(entries) {
  const known = entries.filter((entry) => { const { name, place } = namesOf(entry.id); const family = familyOf(name, place); return family.ours && !family.former; })
    .map((entry) => numbersOf(versionOf(entry))).filter(Boolean);
  return known.toSorted(compareVersions).at(-1) ?? null;
}

/** A later version than this one that something on this computer proves to exist, or null: "not known", never "up to date". */
function newerOf(version, newest, { ours, former }) {
  const mine = numbersOf(version);
  return ours && !former && mine !== null && newest !== null && compareVersions(newest, mine) > 0 ? newest : null;
}

/** One plugin out of all its installations. */
function pluginOf(id, installs, isHere, newest) {
  const { name, place } = namesOf(id);
  const chosen = chooseInstall(installs, isHere);
  const marketplace = Object.hasOwn(NO_MARKETPLACE, place) ? null : place;
  const family = familyOf(name, marketplace);
  const version = versionOf(chosen);
  return {
    name, marketplace, version, ...family,
    origin: marketplace === null ? NO_MARKETPLACE[place] : isText(chosen.readFromFolder) ? 'folder' : 'marketplace',
    state: stateOf(chosen, isHere),
    /** The installation is one of another folder, whether it is on here or not: its commands are run there. */
    ...(isElsewhere(chosen, isHere) && { foreign: true }),
    scope: SCOPES.includes(chosen.scope) ? chosen.scope : null,
    /** On for one project only: whoever is told to leave out what a project brings does not load it. */
    onlyHere: stateOf(chosen, isHere) === 'on' && !installs.some((one) => one.enabled === true && !IN_PROJECT.includes(one.scope)),
    broken: Array.isArray(chosen.errors) && chosen.errors.length > 0,
    newer: newerOf(version, newest, family),
  };
}

const KERNELS = [PRODUCT.plugin, FORMER.plugin];
const rank = ({ ours, alike, state, name }) => [ours ? 0 : alike ? 1 : 2, ours && KERNELS.includes(name) ? 0 : 1, state === 'on' ? 0 : 1];
const inOrder = (one, other) => {
  const [a, b] = [rank(one), rank(other)];
  const first = a.findIndex((n, i) => n !== b[i]);
  return first === -1 ? one.name.localeCompare(other.name, 'en') : a[first] - b[first];
};

/**
 * `{ plugins, unreadable }`, or null when nothing in the list has the known form. `isHere(folder)` is whether an
 * installation for that folder is one for the folder that was asked about.
 */
export function readPlugins(list, isHere) {
  const good = list.filter(isEntry);
  if (list.length > 0 && good.length === 0) return null;
  const plugins = [...Map.groupBy(good, ({ id }) => id)].map(([id, installs]) => pluginOf(id, installs, isHere, newestOf(good)));
  return { plugins: plugins.toSorted(inOrder), unreadable: list.length - good.length };
}

/** How many of ours are seen to have a newer version, and the newest one: `{ count, version }`, or null when none is seen. */
export function behindIn(plugins) {
  const newer = plugins.filter((one) => one.ours && !one.former && one.newer).map((one) => one.newer);
  return newer.length > 0 ? { count: newer.length, version: newer.toSorted(compareVersions).at(-1) } : null;
}

const once = (all) => [...new Set(all)];

/** To look for newer versions of ours and take them, in this order. The earlier name goes away with its marketplace's update. */
export function updateCommands(plugins) {
  const here = plugins.filter(({ ours, origin, state, foreign }) => ours && origin === 'marketplace' && state !== 'elsewhere' && !foreign);
  return [...refreshSteps(plugins), ...here.map((plugin) => stepsOf(plugin).update).filter(Boolean)].map(commandOf);
}

/** The same for those installed only for another folder: each is run in that folder. */
export const elsewhereCommands = (plugins) => plugins.map((plugin) => stepsOf(plugin).update).filter((step) => step?.elsewhere).map(commandOf);

/** The marketplaces of ours whose automatic update a person can turn on in Claude Code. */
export const updatedMarketplaces = (plugins) => once(plugins.filter(({ ours, origin }) => ours && origin === 'marketplace').map(({ marketplace }) => marketplace));

/** To have ours on for the person, those that are on for one project only. */
export const personCommands = (plugins) => plugins.filter(({ ours, onlyHere }) => ours && onlyHere).map((plugin) => `claude plugin install ${idOf(plugin)} --scope user`);

export const installCommands = () => [`claude plugin marketplace add ${new URL(PRODUCT.source).pathname.slice(1)}`, `claude plugin install ${idOf({ name: PRODUCT.plugin, marketplace: PRODUCT.marketplace })}`];
