/**
 * What `claude plugin list --json` says, made into what the page shows. The form is the documented one
 * (code.claude.com/docs/en/plugins/cli-reference, "JSON output", read on 24 December 2026): an array with one object for
 * each installation, where `id`, `version`, `scope`, `enabled` and `installPath` are always present.
 *
 * Folders, the servers of a plugin and the texts of its errors stay here: they can hold a name of a client or a secret.
 */
import { FIRST_GOOD } from './emberdoor-version.mjs';
import { FORMER, MARKETPLACES, PRODUCT } from './identity.mjs';
import { chooseInstall, stateOf } from './plugin-state.mjs';
import { compareVersions, isVersion } from './update/version.mjs';

/** What stands in place of a marketplace for a plugin that was not installed from one. */
const NO_MARKETPLACE = Object.freeze({ inline: 'session', 'skills-dir': 'skills', synced: 'account' });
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
 * A later version than this one that something on this computer proves to exist, or null. The list says nothing of
 * what a marketplace offers, so null is "not known" and never "up to date".
 */
function newerOf(version, installs, { ours, former }) {
  if (!ours) return null;
  const mine = numbersOf(version);
  if (former && mine === null) return FIRST_GOOD;
  if (mine === null) return null;
  const known = [FIRST_GOOD, ...installs.map((install) => numbersOf(versionOf(install))).filter(Boolean)];
  const last = known.toSorted(compareVersions).at(-1);
  return compareVersions(last, mine) > 0 ? last : null;
}

/** One plugin out of all its installations. */
function pluginOf(id, installs, isHere) {
  const { name, place } = namesOf(id);
  const chosen = chooseInstall(installs, isHere);
  const marketplace = Object.hasOwn(NO_MARKETPLACE, place) ? null : place;
  const family = familyOf(name, marketplace);
  const version = versionOf(chosen);
  return {
    name, marketplace, version, ...family,
    origin: marketplace === null ? NO_MARKETPLACE[place] : isText(chosen.readFromFolder) ? 'folder' : 'marketplace',
    state: stateOf(chosen, isHere),
    scope: SCOPES.includes(chosen.scope) ? chosen.scope : null,
    /** On for one project only: whoever is told to leave out what a project brings does not load it. */
    onlyHere: stateOf(chosen, isHere) === 'on' && !installs.some((one) => one.enabled === true && !IN_PROJECT.includes(one.scope)),
    broken: Array.isArray(chosen.errors) && chosen.errors.length > 0,
    newer: newerOf(version, installs, family),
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
  const plugins = [...Map.groupBy(good, ({ id }) => id)].map(([id, installs]) => pluginOf(id, installs, isHere));
  return { plugins: plugins.toSorted(inOrder), unreadable: list.length - good.length };
}

const idOf = ({ name, marketplace }) => `${name}@${marketplace}`;
const at = ({ scope }) => (scope ? ` --scope ${scope}` : '');
const once = (all) => [...new Set(all)];

/** To look for newer versions of ours and take them, in this order. The earlier name goes away with its marketplace's update. */
export function updateCommands(plugins) {
  const mine = plugins.filter(({ ours, origin, state }) => ours && origin === 'marketplace' && state !== 'elsewhere');
  return [
    ...once(mine.map(({ marketplace }) => marketplace)).map((marketplace) => `claude plugin marketplace update ${marketplace}`),
    ...mine.filter(({ former }) => !former).map((plugin) => `claude plugin update ${idOf(plugin)}${at(plugin)}`),
  ];
}

/** What switches a plugin in each state. When it is not known whether it is on, neither is offered. */
const TURN = Object.freeze({ on: 'disable', off: 'enable' });

/** To switch one of ours, or take it away. Null for others, and for one that is installed only for another folder. */
export function switchCommands(plugin) {
  if (!plugin.ours || plugin.state === 'elsewhere') return null;
  const turn = TURN[plugin.state];
  return { turn: turn ? `claude plugin ${turn} ${idOf(plugin)}` : null, remove: `claude plugin uninstall ${idOf(plugin)}${at(plugin)}` };
}

/** To have ours on for the person, those that are on for one project only. */
export const personCommands = (plugins) => plugins.filter(({ ours, onlyHere }) => ours && onlyHere).map((plugin) => `claude plugin install ${idOf(plugin)} --scope user`);

export const installCommands = () => [`claude plugin marketplace add ${new URL(PRODUCT.source).pathname.slice(1)}`, `claude plugin install ${idOf({ name: PRODUCT.plugin, marketplace: PRODUCT.marketplace })}`];
