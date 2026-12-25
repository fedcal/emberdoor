/**
 * What a local install (`scripts/install.mjs --mode local`) writes into files it does not own, and
 * how to point it at this checkout again after the checkout moved or the product changed name.
 * Used by the installer and by `emberdoor migrate`, so both recognise the same entries.
 *
 * An entry is ours only when it runs `node` on an absolute path ending in
 * `plugins/<a plugin of ours>/hooks/<file>.mjs` (or `mcp/server.mjs` for the server). Anything else
 * is somebody else's and comes back unchanged, whatever it is called. No function here mutates its
 * input, and none removes an entry whose replacement does not exist: a project never ends up with
 * fewer gates than it had.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PRODUCT_NAMES, STATE_DIRS, idNamed, isOwnPluginKey, ownPlugin, pluginNamed } from './names.mjs';
import { readPlain } from './safe-write.mjs';
export { currentProduct } from './plugins.mjs';

const ABSOLUTE = /^(?:[A-Za-z]:)?[\\/]/;
const HOOK_PATH = /[\\/]plugins[\\/]([a-z0-9-]+)[\\/]hooks[\\/]([A-Za-z0-9._-]+\.mjs)$/;
const SERVER_PATH = /[\\/]plugins[\\/]([a-z0-9-]+)[\\/]mcp[\\/]server\.mjs$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const scriptOf = (entry) => (isObj(entry) && entry.command === 'node' && Array.isArray(entry.args)
  && typeof entry.args[0] === 'string' && ABSOLUTE.test(entry.args[0]) ? entry.args[0] : '');

/** The key an install record knows a hook by. */
export const hookKey = (hook) => JSON.stringify([hook.type, hook.command, hook.args || []]);

/** { plugin: '<short name>', file } for a hook entry of ours, else null. */
export function ownHook(hook) {
  const m = HOOK_PATH.exec(scriptOf(hook));
  const short = m && hook.type === 'command' ? ownPlugin(m[1]) : null;
  return short ? { plugin: short, file: m[2] } : null;
}

/** True for the memory and contracts server of ours, registered under one of our names. */
export function ownServer(name, server) {
  const m = SERVER_PATH.exec(scriptOf(server));
  return PRODUCT_NAMES.includes(name) && m !== null && ownPlugin(m[1]) === 'core';
}

/**
 * Does the project declare our server under one of our names, and nobody else's under another? Only
 * then is a rule on `mcp__<name>__...` a rule on something of ours.
 */
export function projectServerIsOurs(root) {
  let servers = null;
  try { servers = JSON.parse(readPlain(path.join(root, '.mcp.json')).replace(/^\uFEFF/, '')).mcpServers; } catch { return false; }
  const named = PRODUCT_NAMES.filter((n) => isObj(servers) && Object.hasOwn(servers, n));
  return named.length > 0 && named.every((n) => ownServer(n, servers[n]));
}

/** `(short, file) => path` of a shipped hook script under `pluginsDir`, or null when there is none. */
export function hookLocator(pluginsDir, product, shorts = null) {
  return (short, file) => {
    if (shorts && !shorts.includes(short)) return null;
    // Spelled as `${CLAUDE_PLUGIN_ROOT}/hooks/...` resolves, on Windows too: equal scripts, equal text.
    const full = `${path.join(pluginsDir, pluginNamed(product, short))}/hooks/${file}`;
    return fs.existsSync(full) ? full : null;
  };
}

const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);

/** Everything an entry says except its condition: its group without the hooks, and its own fields. */
const entryKey = ({ hooks, ...group }, { if: condition, ...hook }) => JSON.stringify(sorted([{ ...group, matcher: group.matcher ?? '' }, hook]));

/** One of our hooks with its script at the present path; null when there is no such script. */
function repointed(hook, locate) {
  const own = ownHook(hook);
  const to = own && locate(own.plugin, own.file);
  return to ? { ...hook, args: [to, ...hook.args.slice(1)] } : null;
}

/**
 * Point every hook of ours at the script `locate` gives. Matcher, order, timeout and every other
 * field stay as they are. Two entries that become equal are kept once. Of two that differ only in
 * their condition (`if`), one having none, the one without stays, because it covers every call the
 * other does. Two that differ in anything else both stay: neither may switch the other off.
 * Returns { hooks, changes: [{ event, from, to }], dropped: [{ event, hook }],
 * stale: [{ event, hook }] }; a stale entry has no script here and is left as it was.
 */
export function repointHooks(hooks, locate) {
  const changes = [];
  const stale = [];
  const dropped = [];
  const event = ([name, groups]) => {
    if (!Array.isArray(groups)) return [name, groups];
    const seen = new Set();
    const always = new Set(groups.flatMap((g) => (Array.isArray(g?.hooks) ? g.hooks : []).filter((h) => ownHook(h) && !h.if)
      .map((h) => entryKey(g, repointed(h, locate) || h))));
    const next = groups.flatMap((group) => {
      if (!isObj(group) || !Array.isArray(group.hooks) || !group.hooks.some(ownHook)) return [group];
      const kept = group.hooks.flatMap((hook) => {
        if (!ownHook(hook)) return [hook];
        const now = repointed(hook, locate);
        if (!now) stale.push({ event: name, hook });
        const result = now || hook;
        if (now && hookKey(now) !== hookKey(hook)) changes.push({ event: name, from: hookKey(hook), to: hookKey(now) });
        const key = entryKey(group, result);
        const id = JSON.stringify([key, result.if || null]);
        if (seen.has(id) || (result.if && always.has(key))) { dropped.push({ event: name, hook: result }); return []; }
        seen.add(id);
        return [result];
      });
      return kept.length ? [{ ...group, hooks: kept }] : [];
    });
    return [name, next];
  };
  return { hooks: Object.fromEntries(Object.entries(isObj(hooks) ? hooks : {}).map(event)), changes, dropped, stale };
}

/**
 * Put the servers this checkout ships into a project's `mcpServers`. An entry of ours under any of
 * our names becomes the present one and keeps the fields it had; a server of somebody else under a
 * name we need is a conflict: it stays, and ours is not written.
 * Returns { servers, added: [name], renamed: [[from, to]], conflicts: [name] }.
 */
export function repointServers(existing, shipped) {
  const before = isObj(existing) ? existing : {};
  const conflicts = [];
  const renamed = [];
  const added = [];
  let servers = { ...before };
  for (const [name, server] of Object.entries(shipped)) {
    if (name in before && !ownServer(name, before[name])) { conflicts.push(name); continue; }
    const earlier = PRODUCT_NAMES.includes(name) ? PRODUCT_NAMES.filter((n) => n !== name && ownServer(n, before[n])) : [];
    const old = before[name] ?? before[earlier[0]] ?? null;
    if (!old) added.push(name);
    const env = { ...(isObj(old?.env) ? old.env : {}), ...(server.env || {}) };
    servers = Object.fromEntries(Object.entries(servers).filter(([n]) => !earlier.includes(n)));
    servers[name] = { ...(old || {}), ...server, ...(Object.keys(env).length ? { env } : {}) };
    renamed.push(...earlier.map((n) => [n, name]));
  }
  return { servers, added, renamed, conflicts };
}

/**
 * `enabledPlugins` as a record with our plugins under their present name. The part after the `@` stays:
 * the settings of a project are shared, and an id that is not found here works on another computer.
 */
export function presentPluginKeys(enabled, product) {
  const entries = Array.isArray(enabled) ? enabled.map((k) => [k, true]) : Object.entries(isObj(enabled) ? enabled : {});
  const present = (key) => {
    if (!isOwnPluginKey(key)) return key;
    const [name, marketplace] = key.split('@');
    return `${pluginNamed(product, ownPlugin(name))}@${marketplace}`;
  };
  const own = new Set(entries.map(([k]) => k));
  const off = new Set(entries.filter(([k, on]) => on === false && isOwnPluginKey(k)).map(([k]) => present(k)));
  // A key already spelled the present way wins over the same plugin under a former name, except that
  // a plugin the person switched off under either stays off.
  return Object.fromEntries(entries.filter(([k]) => present(k) === k || !own.has(present(k))).map(([k, on]) => [present(k), off.has(present(k)) ? false : on]));
}

/* --------------------------------------------------------------- CLAUDE.md */

const title = (product) => product[0].toUpperCase() + product.slice(1);

/** The section the installer adds to the CLAUDE.md of a project whose state folder is `stateDir`. */
export function instructionsBlock(product, stateDir) {
  return [
    `## ${title(product)}`,
    '',
    // No @import: the SessionStart hook already injects the index, so an import here
    // made every session pay for the same file twice.
    `Project memory index: \`${stateDir}/memory/INDEX.md\` (injected automatically at session start).`,
    '',
    `Retrieve full facts with the \`${product}\` MCP tool \`memory_search\`. Do not read \`${stateDir}/memory/facts/\` directly.`,
    'Before any recurring or error-prone task, check `runbook_list` and follow the runbook if one applies.',
    'Hand work between agents with `blackboard_write`, returning only the artifact path and a short summary.',
  ].join('\n');
}

/**
 * The state of our section in `text` under any of our names, and the text to write:
 *   present   it is there as we write it now
 *   replaced  it was there as we wrote it under a former name; `text` has the present one
 *   edited    there is a section of that title a person changed; `text` is unchanged
 *   absent    there is none
 */
export function rewireInstructions(text, product, stateDir) {
  const now = instructionsBlock(product, stateDir);
  if (text.includes(now)) return { state: 'present', text };
  const former = PRODUCT_NAMES.flatMap((n) => STATE_DIRS.map((dir) => instructionsBlock(n, dir))).find((b) => text.includes(b));
  if (former) return { state: 'replaced', text: text.replace(former, () => now) };
  return { state: PRODUCT_NAMES.some((n) => text.includes(`## ${title(n)}`)) ? 'edited' : 'absent', text };
}

/* ---------------------------------------------------------- the install record */

/**
 * The `merged` part and plugin names of an install record, under the present paths and names. The
 * recorded `enabledPlugins` follow only a caller that rewrites those of the settings, which sets
 * `pluginIds`: for any other they still name what the settings hold.
 */
export function repointRecord(state, { product, locate, pluginIds = false }) {
  const merged = isObj(state?.merged) ? state.merged : {};
  const key = (recorded) => {
    try {
      const [type, command, args] = JSON.parse(recorded);
      const now = repointed({ type, command, args }, locate);
      return now ? hookKey(now) : recorded;
    } catch { return recorded; }
  };
  const plugin = (name) => { const s = ownPlugin(name); return s === null ? name : pluginNamed(product, s); };
  const unique = (list) => [...new Map(list.map((x) => [JSON.stringify(x), x])).values()];
  return {
    ...state,
    plugins: unique((state?.plugins || []).map(plugin)),
    files: (state?.files || []).map((f) => (f?.source?.plugin ? { ...f, source: { ...f.source, plugin: plugin(f.source.plugin) } } : f)),
    merged: {
      ...merged,
      ...(merged.settings ? {
        settings: {
          ...merged.settings,
          hooks: unique((merged.settings.hooks || []).map((h) => ({ ...h, key: key(h.key) }))),
          ...(pluginIds ? { enabledPlugins: Object.keys(presentPluginKeys(merged.settings.enabledPlugins || [], product)) } : {}),
        },
      } : {}),
      ...(merged.mcp ? { mcp: { ...merged.mcp, servers: unique((merged.mcp.servers || []).map((n) => (PRODUCT_NAMES.includes(n) ? product : n))) } } : {}),
    },
  };
}

/**
 * The server names a record may list, given the `mcpServers` the project has now: one of our names only
 * while the server there is ours. The name we would like to use may belong to a person's server, and
 * `uninstall` removes what the record lists.
 */
export const recordableServers = (names, servers) => [...new Set(names)].filter((n) => !PRODUCT_NAMES.includes(n) || ownServer(n, servers?.[n]));

/** The recorded path of a copied agent or skill as it would be spelled under `product`. */
export const recordedPathNamed = (product, recorded) => String(recorded).split('/').map((part) => idNamed(product, part)).join('/');
