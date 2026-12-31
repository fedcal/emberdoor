/**
 * What of Emberdoor is installed and whether its hooks are as they were released. Read when somebody asks,
 * with the kernel's own functions, found beside this plugin as an installation puts it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KERNEL = 'emberdoor-core';
const newestFirst = (a, b) => b.localeCompare(a, 'en', { numeric: true });

function kernelRoot() {
  const versions = path.join(ROOT, '..', '..', KERNEL);
  let names = [];
  try { names = fs.readdirSync(versions).sort(newestFirst); } catch { /* not the layout of an installation */ }
  return [path.join(ROOT, '..', KERNEL), ...names.map((v) => path.join(versions, v))].find((dir) => fs.existsSync(path.join(dir, 'lib', 'integrity.mjs'))) ?? null;
}
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const count = (dir, fits) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(fits).length; } catch { return 0; } };
const hookScripts = (root) => Object.entries(readJson(path.join(root, 'hooks', 'hooks.json'))?.hooks ?? {})
  .flatMap(([event, entries]) => entries.flatMap((e) => e.hooks ?? []).map((h) => ({ event, script: path.basename((h.args ?? []).find((a) => a.endsWith('.mjs')) ?? '') || null })));

function describe({ name, root }, enabled, checkIntegrity) {
  const { status, problems } = checkIntegrity(root);
  const drifted = [...new Set(problems.map((p) => p.file).filter((f) => typeof f === 'string'))];
  return {
    name, version: readJson(path.join(root, '.claude-plugin', 'plugin.json'))?.version ?? null, enabled: enabled === null ? null : enabled.has(name),
    agents: count(path.join(root, 'agents'), (e) => e.isFile() && e.name.endsWith('.md')), skills: count(path.join(root, 'skills'), (e) => e.isDirectory()),
    integrity: status, drifted,
    hooks: hookScripts(root).map((h) => ({ ...h, state: status === 'match' ? 'match' : drifted.some((f) => path.basename(f) === h.script) ? 'drift' : status === 'drift' ? 'match' : 'not measured' })),
  };
}

/** `{ plugins, unread }`: `unread` says which settings file cannot be read, and then nobody knows what is enabled. Null when the kernel is not there to look with. `pluginsDir` is for a test. */
export async function readInstalled({ project, pluginsDir } = {}) {
  const kernel = kernelRoot();
  if (!kernel) return null;
  const load = (name) => import(pathToFileURL(path.join(kernel, 'lib', name)).href);
  const [{ checkIntegrity }, { defaultPluginsDir, enabledPluginNames, pluginRoots, unreadSettings }] = await Promise.all([load('integrity.mjs'), load('plugins.mjs')]);
  const where = project ? { root: project } : {};
  const unread = (unreadSettings?.(where) ?? []).map((f) => f.reason); // an older kernel does not have it
  const enabled = unread.length ? null : enabledPluginNames(where);
  return { unread, plugins: pluginRoots(pluginsDir ?? defaultPluginsDir()).map((p) => describe(p, enabled, checkIntegrity)) };
}
