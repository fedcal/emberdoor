/**
 * Under which name our marketplace is registered on this computer.
 *
 * A marketplace keeps the name it was added under: a person who added ours before the product was
 * renamed still has the former name, and there only `<plugin>@<former name>` works. Whatever writes
 * or prints a plugin id asks here. Node standard library only; reads, never writes.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw new MarketplaceUnknown(`cannot read ${file} (${err.code})`);
  }
  let value;
  try { value = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new MarketplaceUnknown(`${file} is not valid JSON`); }
  if (!isObj(value)) throw new MarketplaceUnknown(`${file} is not a JSON object`);
  return value;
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
 * `{ id, registered, stale, source }`. `id` is the name to write after the `@`: the registered one,
 * or the present name when ours is not registered. `stale`: the registered copy does not list
 * `plugin`, so it has to be updated first. `source` is what a project may declare for it.
 * Throws MarketplaceUnknown when the name cannot be established.
 */
export function marketplaceInUse({ env = process.env, home = os.homedir(), plugin } = {}) {
  const dir = pluginsHome(env, home);
  const known = readRecord(path.join(dir, 'known_marketplaces.json')) ?? {};
  const named = PRODUCT_NAMES.filter((id) => Object.hasOwn(known, id));
  const ours = named.filter((id) => isOurs(id, known[id]));
  if (!ours.length) {
    if (named.includes(MARKETPLACE_ID)) throw new MarketplaceUnknown(`another marketplace is registered as "${MARKETPLACE_ID}"`);
    return { id: MARKETPLACE_ID, registered: false, stale: false, source: DEFAULT_SOURCE };
  }
  const id = ours.length > 1 ? inUse(ours, dir) : ours[0];
  const names = listed(known[id]);
  // A folder of this computer means nothing to the other people of a project.
  const { source } = known[id];
  const shareable = REPO.test(String(source?.repo ?? source?.url ?? ''));
  return { id, registered: true, stale: Boolean(plugin && names && !names.includes(plugin)), source: shareable ? source : DEFAULT_SOURCE };
}

/** The declaration of the marketplace in a project's settings; one that is there already stays as it is. */
export const declareMarketplace = (current, { id, source }) => ({ ...(isObj(current) ? current : {}), [id]: current?.[id] ?? { source } });

/** What a person is told about the name, one line each. */
export function marketplaceLines({ id, registered, stale }) {
  if (!registered) return [`marketplace: ${id} (not registered on this computer yet)`];
  const lines = [`marketplace: ${id} (the name it is registered under on this computer)`];
  if (id !== MARKETPLACE_ID) lines.push(`  on a computer that registered it as ${MARKETPLACE_ID}, plugin ids ending in @${id} are not found`);
  if (stale) lines.push(`  its copy here is older than this release; first run: claude plugin marketplace update ${id}`);
  return lines;
}
