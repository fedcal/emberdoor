/**
 * What else is loaded beside Emberdoor (ROADMAP M07, idea 5 of §4.3): other plugins' hooks that
 * register the same event and an overlapping matcher, and rule files that name agents which
 * are not installed. Read-only; nothing here writes to disk.
 *
 * Sources:
 *   - the plugin registry `~/.claude/plugins/installed_plugins.json` (version 2: `plugins` maps
 *     "name@marketplace" to install records carrying `scope`, `installPath`, `projectPath`);
 *   - each plugin's `hooks/hooks.json`, plus a `hooks` path or object in its plugin.json;
 *   - the `hooks` key of the user, project and local settings files;
 *   - rule files under `~/.claude/rules/` and `<project>/.claude/rules/`.
 *
 * An absent registry is a measurement (no marketplace plugins); one that does not parse, or has
 * an unknown shape, is `could-not-measure`. A disabled plugin is skipped: its hooks do not run.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ownPlugin, pluginAliases } from './names.mjs';
import { userSettingsFile } from './renamed-rules.mjs';

/** Agent types the runtime provides without any file on disk. */
export const BUILT_IN_AGENTS = ['general-purpose', 'Explore', 'Plan', 'statusline-setup', 'claude-code-guide'];

/** A plugin of ours, under any name the product has had. */
export const isEmberdoor = (name) => Boolean(ownPlugin(name));
const bare = (id) => String(id).split('@')[0];

function readJson(file) {
  try { return { value: JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { return { error: e.message }; }
}

function same(a, b) {
  try { return fs.realpathSync(a) === fs.realpathSync(b); } catch { return path.resolve(a) === path.resolve(b); }
}

/** Whether a path is there. `existsSync` answers "no" for one that may not be opened; this throws. */
function isThere(file) {
  try { fs.statSync(file); return true; } catch (e) { if (['ENOENT', 'ENOTDIR'].includes(e.code)) return false; throw e; }
}

/** Throws, with the reason, when a plugin's folder is missing or closed: then nothing is known about it. */
function openPlugin(root) {
  try { fs.accessSync(root, fs.constants.R_OK | fs.constants.X_OK); fs.readdirSync(root); } catch (e) {
    throw new Error(e.code === 'ENOENT' ? `install path missing: ${root}` : `${root} could not be opened (${e.code ?? e.message})`);
  }
}

/**
 * Installed plugins that apply to this project. `pathless` are the ones whose record does not say where they are.
 * @returns {{status: 'ok'|'absent'|'could-not-measure', reason?: string, plugins: {id,name,root}[], pathless?: string[]}}
 */
export function installedPlugins(home, projectRoot, enabled) {
  const file = path.join(home, '.claude', 'plugins', 'installed_plugins.json');
  if (!fs.existsSync(file)) return { status: 'absent', plugins: [] };
  const { value, error } = readJson(file);
  if (error) return { status: 'could-not-measure', reason: `${file} does not parse: ${error}`, plugins: [] };
  if (!value || typeof value.plugins !== 'object' || value.version !== 2) {
    return { status: 'could-not-measure', reason: `${file} is not a version 2 registry`, plugins: [] };
  }
  const plugins = [];
  const pathless = [];
  for (const [id, records] of Object.entries(value.plugins)) {
    if (enabled && ![bare(id), ...pluginAliases(bare(id))].some((n) => enabled.has(n))) continue;
    for (const rec of Array.isArray(records) ? records : [null]) {
      if (rec?.projectPath && !same(rec.projectPath, projectRoot)) continue;
      if (typeof rec?.installPath !== 'string' || !rec.installPath) { pathless.push(`${id}: the plugin list does not say where it is`); continue; }
      plugins.push({ id, name: bare(id), root: rec.installPath });
    }
  }
  return { status: 'ok', plugins, pathless };
}

/** Hook registrations of one plugin: [{event, matcher}], or an error string. */
export function pluginHooks(root) {
  const configs = [];
  const main = path.join(root, 'hooks', 'hooks.json');
  try { openPlugin(root); if (isThere(main)) configs.push(main); } catch (e) { return { error: e.message }; }
  const manifest = readJson(path.join(root, '.claude-plugin', 'plugin.json')).value;
  const declared = manifest?.hooks;
  const inline = [];
  for (const ref of typeof declared === 'string' ? [declared] : Array.isArray(declared) ? declared : []) {
    if (typeof ref === 'string') configs.push(path.resolve(root, ref));
    else if (ref && typeof ref === 'object') inline.push(ref);
  }
  if (declared && typeof declared === 'object' && !Array.isArray(declared)) inline.push(declared);
  const regs = [];
  for (const file of [...new Set(configs)]) {
    const { value, error } = readJson(file);
    if (error) return { error: `${file} does not parse` };
    regs.push(...registrations(value));
  }
  for (const obj of inline) regs.push(...registrations(obj));
  return { regs };
}

/** Flatten a `{hooks: {Event: [{matcher, hooks: [...]}]}}` object (or its inner map). */
export function registrations(cfg) {
  const map = cfg?.hooks && typeof cfg.hooks === 'object' ? cfg.hooks : {};
  const out = [];
  for (const [event, entries] of Object.entries(map)) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      const scripts = (entry?.hooks || []).flatMap((h) => (h?.args || []).map(String))
        .filter((a) => /\.(mjs|cjs|js|sh|py)$/.test(a)).map((a) => a.replace(/^\$\{CLAUDE_PLUGIN_ROOT\}\//, ''));
      out.push({ event, matcher: entry?.matcher ?? '', scripts });
    }
  }
  return out;
}

const WILD = (m) => m === '' || m === '*' || m == null;

function tokenMatches(pattern, value) {
  if (pattern === value) return true;
  try { return new RegExp(`^(?:${pattern})$`).test(value); } catch { return false; }
}

/** Whether two matchers can select the same tool or source, as the runtime compares them. */
export function matchersOverlap(a, b) {
  if (WILD(a) || WILD(b)) return true;
  const as = String(a).split('|');
  const bs = String(b).split('|');
  return as.some((x) => bs.some((y) => tokenMatches(x, y) || tokenMatches(y, x)));
}

const SETTINGS_LAYERS = (home, projectRoot, env) => [
  ['user settings', userSettingsFile(env, home)],
  ['project settings', path.join(projectRoot, '.claude', 'settings.json')],
  ['local settings', path.join(projectRoot, '.claude', 'settings.local.json')],
];

/**
 * Emberdoor registrations that share an event and an overlapping matcher with another source.
 * @returns {{status, reason?, overlaps: string[], otherPlugins: number, unread: string[]}}
 */
export function hookOverlaps({ pluginRoot, emberdoorName, inventory, home, projectRoot, env = process.env }) {
  const ours = [];
  const own = pluginHooks(pluginRoot);
  for (const r of own.regs || []) ours.push({ ...r, source: emberdoorName });
  const others = [];
  const unread = [...(inventory.pathless ?? [])];
  let otherPlugins = 0;
  for (const p of inventory.plugins) {
    if (p.name === emberdoorName && same(p.root, pluginRoot)) continue;
    const h = pluginHooks(p.root);
    if (h.error) { unread.push(`${p.id}: ${h.error}`); continue; }
    if (isOwnPlugin(p)) {
      if (p.name !== emberdoorName) for (const r of h.regs) ours.push({ ...r, source: p.name });
      continue;
    }
    otherPlugins += 1;
    for (const r of h.regs) others.push({ ...r, source: p.id });
  }
  for (const [label, file] of SETTINGS_LAYERS(home, projectRoot, env)) {
    if (!fs.existsSync(file)) continue;
    const { value, error } = readJson(file);
    if (error) { unread.push(`${label}: ${file} does not parse`); continue; }
    for (const r of registrations(value)) others.push({ ...r, source: label });
  }
  const overlaps = [];
  for (const f of ours) {
    const hits = others.filter((o) => o.event === f.event && matchersOverlap(f.matcher, o.matcher));
    if (!hits.length) continue;
    const who = [...new Set(hits.map((o) => `${o.source} ("${WILD(o.matcher) ? '*' : o.matcher}")`))];
    const what = f.scripts.length ? `: ${f.scripts.join(', ')}` : '';
    overlaps.push(`${f.event}/${WILD(f.matcher) ? '*' : f.matcher} — ${f.source}${what}; also ${who.join(', ')}`);
  }
  return {
    status: inventory.status === 'could-not-measure' || unread.length ? 'could-not-measure' : 'ok',
    reason: [inventory.reason, ...unread].filter(Boolean).join('; '),
    overlaps: [...new Set(overlaps)],
    otherPlugins,
    unread,
  };
}

/* ------------------------------------------------------------- rule files */

function markdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...markdownFiles(full));
    else if (e.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

const NAME = /^[A-Za-z][\w-]*(?::[\w-]+)?$/;
const clean = (cell) => cell.replace(/[*`]/g, '').trim();

/** Agent names a rule file refers to, by high-precision patterns only. */
export function namedAgents(text) {
  const names = new Set();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i += 1) {
    const header = lines[i].trim();
    if (!header.startsWith('|')) continue;
    const first = clean(header.split('|')[1] || '');
    if (!/^agents?$/i.test(first) || !/^\|\s*:?-{3,}/.test(lines[i + 1].trim())) continue;
    for (let j = i + 2; j < lines.length && lines[j].trim().startsWith('|'); j += 1) {
      const cell = clean(lines[j].split('|')[1] || '');
      if (NAME.test(cell)) names.add(cell);
    }
  }
  for (const re of [
    /subagent_type:\s*["'`]?([A-Za-z][\w:-]*)/g,
    /\*\*([A-Za-z][\w:-]*)\*\*\s+agent\b/g,
    /`([A-Za-z][\w:-]*)`\s+agent\b/g,
  ]) {
    for (const m of text.matchAll(re)) if (NAME.test(m[1])) names.add(m[1]);
  }
  return names;
}

function agentNamesIn(dir, pluginName) {
  const out = [];
  for (const file of markdownFiles(dir)) {
    const name = readName(file, path.basename(file, '.md'));
    out.push(name);
    if (pluginName) out.push(`${pluginName}:${name}`);
  }
  return out;
}

/** Every agent type available in this session, lower-cased. */
export function installedAgents({ home, projectRoot, pluginRoots }) {
  const all = [
    ...BUILT_IN_AGENTS,
    ...agentNamesIn(path.join(home, '.claude', 'agents')),
    ...agentNamesIn(path.join(projectRoot, '.claude', 'agents')),
    ...pluginRoots.flatMap(({ name, root }) => agentNamesIn(path.join(root, 'agents'), name)),
  ];
  return new Set(all.map((n) => n.toLowerCase()));
}

/**
 * Rule files that load beside Emberdoor and the agents they name that are not installed.
 * @returns {{dirs: string[], files: string[], missing: {file, names: string[]}[]}}
 */
export function ruleFileAgents({ home, projectRoot, pluginRoots }) {
  const dirs = [path.join(home, '.claude', 'rules'), path.join(projectRoot, '.claude', 'rules')];
  const files = dirs.flatMap(markdownFiles);
  const installed = installedAgents({ home, projectRoot, pluginRoots });
  const missing = [];
  for (const file of files) {
    const names = [...namedAgents(fs.readFileSync(file, 'utf8'))]
      .filter((n) => !installed.has(n.toLowerCase())).sort();
    if (names.length) missing.push({ file, names });
  }
  return { dirs, files, missing };
}

/* --------------------------------------------------------- shared names */

/** The `name` of the front matter. The same word further down is text, and names nothing. */
const readName = (file, fallback) => {
  const front = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
  return (/^name:\s*["']?([^"'\r\n]+)/m.exec(front)?.[1] ?? fallback).trim();
};

function skillsUnder(dir) {
  if (isThere(path.join(dir, 'SKILL.md'))) return [{ kind: 'skill', name: readName(path.join(dir, 'SKILL.md'), path.basename(dir)), file: path.join(dir, 'SKILL.md') }];
  return fs.readdirSync(dir).map((name) => ({ kind: 'skill', name, file: path.join(dir, name, 'SKILL.md') }))
    .filter((s) => isThere(s.file)).map((s) => ({ ...s, name: readName(s.file, s.name) }));
}
const pagesUnder = (at, kind) => (fs.statSync(at).isDirectory() ? markdownFiles(at) : [at])
  .map((file) => ({ kind, name: readName(file, path.basename(file, '.md')), file }));

/** The skills, commands and agents under one directory: [{ kind, name, file }]. */
export function assetsIn(dir) {
  const at = (sub, read) => (isThere(path.join(dir, sub)) ? read(path.join(dir, sub)) : []);
  return [...at('skills', skillsUnder), ...at('commands', (d) => pagesUnder(d, 'command')), ...at('agents', (d) => pagesUnder(d, 'agent'))];
}

/**
 * The assets of a plugin: its usual folders and the paths its manifest declares. Throws when its folder or a
 * declared path cannot be read, or is written in a form this reader does not know.
 */
export function pluginAssets(root) {
  openPlugin(root);
  const file = path.join(root, '.claude-plugin', 'plugin.json');
  const manifest = isThere(file) ? readJson(file) : { value: {} };
  if (manifest.error) throw new Error(`plugin.json does not parse: ${manifest.error}`);
  const declared = (key, read) => [manifest.value?.[key] ?? []].flat().flatMap((ref) => {
    if (typeof ref !== 'string') throw new Error(`plugin.json declares "${key}" in a form that is not a path`);
    return read(path.resolve(root, ref));
  });
  const all = [...assetsIn(root), ...declared('skills', skillsUnder), ...declared('commands', (p) => pagesUnder(p, 'command')), ...declared('agents', (p) => pagesUnder(p, 'agent'))];
  return [...new Map(all.map((a) => [a.file, a])).values()];
}

/** Ours by its manifest: anybody may publish a plugin whose name starts like ours. */
export function isOwnPlugin({ name, root }) {
  return isEmberdoor(name) && Boolean(readJson(path.join(root, '.claude-plugin', 'plugin.json')).value?.metadata?.['emberdoor.vertical']);
}

/**
 * Names an Emberdoor skill or agent shares with one installed from somewhere else (ROADMAP M103,
 * REQ-ECCS-001). A report, never a gate: another author's asset is allowed to have the same name.
 * Commands built into Claude Code are not compared, because no file on disk lists them.
 * `unread` names the plugins whose assets could not be read, and why. A missing folder is one of them: the
 * plugin list says that the plugin is installed, so its names are unknown, not absent.
 * @returns {{ shared: { name: string, emberdoor: string[], others: string[] }[], unread: string[] }}
 */
export function nameCollisions({ home, projectRoot, emberdoorRoots, otherPlugins }) {
  const ours = new Map();
  for (const { name: plugin, root } of emberdoorRoots) {
    for (const a of assetsIn(root)) ours.set(a.name, [...(ours.get(a.name) ?? []), `${plugin}:${a.name} (${a.kind})`]);
  }
  const unread = [];
  const ofPlugin = ({ id, name, root }) => {
    try { return pluginAssets(root).map((a) => ({ ...a, from: `${name}:${a.name} (${a.kind})` })); } catch (e) { unread.push(`${id}: ${e.message}`); return []; }
  };
  const theirs = [
    ...assetsIn(path.join(home, '.claude')).map((a) => ({ ...a, from: `your own ${a.kind} ${a.file}` })),
    ...(same(home, projectRoot) ? [] : assetsIn(path.join(projectRoot, '.claude')).map((a) => ({ ...a, from: `this project's ${a.kind} ${a.file}` }))),
    ...otherPlugins.flatMap(ofPlugin),
  ];
  const shared = [...ours].map(([name, emberdoor]) => ({
    name, emberdoor: [...new Set(emberdoor)], others: [...new Set(theirs.filter((t) => t.name === name).map((t) => t.from))],
  })).filter((c) => c.others.length).sort((a, b) => a.name.localeCompare(b.name));
  return { shared, unread };
}
