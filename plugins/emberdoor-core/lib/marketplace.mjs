/**
 * Under which name our marketplace is registered on this computer.
 *
 * A marketplace keeps the name it was added under: a person who added ours before the product was
 * renamed still has the former name, and there only `<plugin>@<former name>` works. Whatever writes
 * or prints a plugin id asks here. Node standard library only; reads, never writes.
 */
import os from 'node:os';
import path from 'node:path';
import { readObject } from './json-object.mjs';
import { MARKETPLACE_ID, PRODUCT_NAMES, isOwnPluginKey, ownPlugin } from './names.mjs';
import { userSettingsFile } from './renamed-rules.mjs';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const REPO = new RegExp(`^(?:https://github\\.com/|git@github\\.com:)?fedcal/(?:${PRODUCT_NAMES.join('|')})(?:\\.git)?/?$`, 'i');
const DEFAULT_SOURCE = Object.freeze({ source: 'github', repo: `fedcal/${MARKETPLACE_ID}` });

/** The name cannot be established; the caller says so, writes nothing and exits 2. */
export class MarketplaceUnknown extends Error {}

/** Claude Code's plugins folder, where it records marketplaces and installed plugins. */
export function pluginsHome(env = process.env, home = os.homedir()) {
  return env.CLAUDE_CODE_PLUGIN_CACHE_DIR ? path.resolve(env.CLAUDE_CODE_PLUGIN_CACHE_DIR) : path.join(path.dirname(userSettingsFile(env, home)), 'plugins');
}

/** A JSON object, or null when there is no such file. Anything else is not known. */
function readRecord(file) {
  try { return readObject(file); } catch (err) { throw new MarketplaceUnknown(err.message); }
}

/** The part of a registered source that a project may share: never a header, a path or a second address. */
function shared({ source, repo, url, ref }) {
  const kept = repo === undefined ? { source, url, ref } : { source, repo, ref };
  return Object.fromEntries(Object.entries(kept).filter(([, v]) => typeof v === 'string'));
}

/** The plugin names the registered copy lists, or null when it cannot be read. */
function listed(entry) {
  if (typeof entry?.installLocation !== 'string') return null;
  try {
    const { plugins } = readRecord(path.join(entry.installLocation, '.claude-plugin', 'marketplace.json')) ?? {};
    return Array.isArray(plugins) ? plugins.map((p) => String(p?.name)) : null;
  } catch { return null; }
}

/** Somebody else may use the same name: ours comes from our repository, or lists our core plugin. */
function isOurs(id, entry) {
  if (REPO.test(String(entry?.source?.repo ?? entry?.source?.url ?? ''))) return true;
  const names = listed(entry);
  if (!names) throw new MarketplaceUnknown(`a marketplace is registered as "${id}", and what it holds cannot be read`);
  return names.some((n) => ownPlugin(n) === 'core');
}

/** Of several names of ours, the one the installed plugins use; the present name when that does not decide. */
function inUse(ids, dir) {
  const installed = readRecord(path.join(dir, 'installed_plugins.json'))?.plugins;
  const used = new Set(Object.keys(isObj(installed) ? installed : {}).filter(isOwnPluginKey).map((k) => k.split('@')[1]));
  const found = ids.filter((id) => used.has(id));
  return found.length === 1 ? found[0] : MARKETPLACE_ID;
}

/**
 * `{ id, names, registered, stale, source }`. `id` is the name that works on this computer: the
 * registered one, or the present name when ours is not registered. `names` are the ones to write
 * into a project, which other computers share: a former `id` and the present name, unless somebody
 * else's marketplace has the present name here. `stale`: the registered copy does not list `plugin`,
 * so it has to be updated first. `source` is what a project may declare for `id`.
 * Throws MarketplaceUnknown when the name cannot be established.
 */
export function marketplaceInUse({ env = process.env, home = os.homedir(), plugin } = {}) {
  const dir = pluginsHome(env, home);
  const known = readRecord(path.join(dir, 'known_marketplaces.json')) ?? {};
  const named = PRODUCT_NAMES.filter((id) => Object.hasOwn(known, id));
  const ours = named.filter((id) => isOurs(id, known[id]));
  if (!ours.length) {
    if (named.includes(MARKETPLACE_ID)) throw new MarketplaceUnknown(`another marketplace is registered as "${MARKETPLACE_ID}"`);
    return { id: MARKETPLACE_ID, names: [MARKETPLACE_ID], registered: false, stale: false, source: DEFAULT_SOURCE };
  }
  const id = ours.length > 1 ? inUse(ours, dir) : ours[0];
  const names = listed(known[id]);
  // A folder of this computer means nothing to the other people of a project.
  const { source } = known[id];
  const shareable = REPO.test(String(source?.repo ?? source?.url ?? ''));
  const taken = named.includes(MARKETPLACE_ID) && !ours.includes(MARKETPLACE_ID);
  return {
    id,
    names: id === MARKETPLACE_ID || taken ? [id] : [id, MARKETPLACE_ID],
    registered: true,
    stale: Boolean(plugin && names && !names.includes(plugin)),
    source: shareable ? shared(source) : DEFAULT_SOURCE,
  };
}

/** A project's marketplaces with ours declared under each of its names; one that is there stays as it is. */
export const declareMarketplace = (current, { id, names, source }) => ({
  ...(isObj(current) ? current : {}),
  ...Object.fromEntries(names.map((name) => [name, current?.[name] ?? { source: name === id ? source : DEFAULT_SOURCE }])),
});

const plain = (name) => ownPlugin(name) ?? name;

/** The entries of our marketplace in an `enabledPlugins`, under any of the names. */
const ownEntries = (enabled) => (Array.isArray(enabled) ? enabled.map((k) => [k, true]) : Object.entries(isObj(enabled) ? enabled : {}))
  .map(([key, on]) => [String(key).split('@'), on])
  .filter(([parts]) => parts.length === 2 && PRODUCT_NAMES.includes(parts[1]))
  .map(([[name, marketplace], on]) => ({ plugin: plain(name), marketplace, on }));

/**
 * Which ids enabling `plugins` adds, under each of `names`, to the `enabledPlugins` that the people
 * of a project share. Only what that file says counts: one person's settings.local.json never decides
 * for the others (issue #388).
 * Returns { ids, off }. `off` are the plugins the file switches off, whatever name of the plugin or the
 * marketplace it uses: none of their ids is added. A plugin it has under a marketplace, by any of its
 * names, is not added there again.
 */
export function pluginIdsToAdd(plugins, names, enabled) {
  const entries = ownEntries(enabled);
  const switchedOff = new Set(entries.filter((e) => e.on === false).map((e) => e.plugin));
  const there = new Set(entries.map((e) => `${e.plugin}@${e.marketplace}`));
  return {
    ids: plugins.filter((p) => !switchedOff.has(plain(p)))
      .flatMap((p) => names.filter((n) => !there.has(`${plain(p)}@${n}`)).map((n) => `${p}@${n}`)),
    off: plugins.filter((p) => switchedOff.has(plain(p))),
  };
}

/** The person's own Claude Code settings, only read: { enabled }, or { error } when they cannot be read. */
export function userPlugins(env = process.env, home = os.homedir()) {
  try { return { enabled: readObject(userSettingsFile(env, home))?.enabledPlugins }; } catch (err) { return { error: err.message }; }
}

/**
 * Which of `plugins`, turned on by the project file under each of `names`, this person has off:
 * `local` in their settings.local.json, `user` in their user settings (`userPlugins()`).
 * Claude Code goes by the exact id: settings.local.json wins over the project file, and the project
 * file over the user settings. `open` are therefore the ids that are on for them all the same.
 */
export function offForPerson(plugins, names, personal, { enabled, error } = {}) {
  const [mine, user] = [ownEntries(personal), ownEntries(enabled)];
  const about = (entries, p) => entries.filter((e) => e.plugin === plain(p));
  const refused = (entries) => entries.some((e) => e.on === false) && !entries.some((e) => e.on === true);
  const exact = new Set(Array.isArray(personal) ? personal : Object.keys(isObj(personal) ? personal : {}));
  const local = plugins.filter((p) => refused(about(mine, p)));
  const byUser = plugins.filter((p) => !about(mine, p).length && refused(about(user, p)));
  const open = [...local, ...byUser].flatMap((p) => names.map((n) => `${p}@${n}`)).filter((id) => !exact.has(id));
  return { local, user: byUser, open, error };
}

const LOCAL_FILE = '.claude/settings.local.json';

/** What a person is told about the plugins of `pluginIdsToAdd().off` and of `offForPerson()`. */
export function offLines(off, { local, user, open, error }) {
  const isOpen = (p) => open.some((id) => id.startsWith(`${p}@`));
  const [closed, partly] = [local.filter((p) => !isOpen(p)), local.filter(isOpen)];
  return [
    ...(off.length ? [
      `left off, because this project switched them off: ${off.join(', ')}`,
      '  to turn one on, change its entry in .claude/settings.json yourself',
    ] : []),
    ...(closed.length ? [`left off for you only, by your ${LOCAL_FILE}: ${closed.join(', ')} (the project file turns them on for the others)`] : []),
    ...(partly.length ? [`switched off in your ${LOCAL_FILE}, but not under every id the project turns on: ${partly.join(', ')}`] : []),
    ...(user.length ? [`off in your user settings, but on in this project, whose file wins: ${user.join(', ')}`] : []),
    ...(open.length ? [
      `  to keep one off here, for you only, add its lines to "enabledPlugins" in ${LOCAL_FILE} yourself:`,
      ...open.map((id) => `    "${id}": false`),
    ] : []),
    ...([...off, ...local].some((p) => plain(p) === 'core') ? ['  where emberdoor-core is off, no gate runs'] : []),
    ...(error ? [`it is not known which plugins you have off in your user settings: ${error}`] : []),
  ];
}

/** What a person is told about the name, one line each. */
export function marketplaceLines({ id, names, registered, stale }) {
  if (!registered) return [`marketplace: ${id} (not registered on this computer yet)`];
  const lines = [`marketplace: ${id} (the name it is registered under on this computer)`];
  if (names.length > 1) {
    lines.push(`  plugin ids are written under both names, ${names.join(' and ')}, so that the project also works where it is registered as ${MARKETPLACE_ID}`);
    lines.push(`  the price: Claude Code registers the second marketplace here too, and where ${id} is not registered every session logs a failed install of it`);
  } else if (id !== MARKETPLACE_ID) {
    lines.push(`  another marketplace is registered here as ${MARKETPLACE_ID}, so no id is written under that name: where ours is registered as ${MARKETPLACE_ID}, ids ending in @${id} are not found`);
  }
  if (stale) lines.push(`  its copy here is older than this release; first run: claude plugin marketplace update ${id}`);
  return lines;
}
