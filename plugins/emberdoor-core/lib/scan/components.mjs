/**
 * What a plugin manifest and a marketplace name: component paths, inline servers and hooks, and
 * the plugins a marketplace installs from this tree (AUTHORING.md §1.1).
 */
import fs from 'node:fs';
import path from 'node:path';
import { readBounded, inside, toPosix, isNetworkPath, decode } from './safe-fs.mjs';
import { readJson } from './sources.mjs';
import { judgeHooks, judgeCommand } from './commands.mjs';
import { judgeMcp } from './mcp.mjs';
import { safe } from './safe-text.mjs';

const MARKDOWN_KEYS = ['skills', 'commands', 'agents', 'workflows', 'outputStyles'];

const quietJson = (file, base) => {
  const r = readBounded(file, base);
  if (r.status !== 'ok') return null;
  try { const v = JSON.parse(decode(r.buffer)); return v && typeof v === 'object' ? v : null; } catch { return null; }
};

/** The path strings of a component value: a string, a list, or commands as `{name: {source}}`. */
const pathsIn = (value) => [value].flat().flatMap((v) => {
  if (typeof v === 'string') return [v];
  if (v && typeof v === 'object') return Object.values(v).map((c) => c?.source).filter((s) => typeof s === 'string');
  return [];
});

/** A path named by a manifest, checked as text before anything is touched. Null when not usable. */
function local(ctx, value, root, base, at, what) {
  if (isNetworkPath(value)) { ctx.cnm(at, `${what} is a network path; not read`); return null; }
  const full = path.resolve(root, value);
  if (!inside(base, full)) { ctx.cnm(at, `${what} ${safe(value, 80)} is outside the tree; not read`); return null; }
  if (!fs.existsSync(full)) { ctx.cnm(at, `${what} ${safe(value, 80)} is named by the manifest and does not exist`); return null; }
  return full;
}

/** Records the component paths of one manifest (or marketplace entry) as parts of the tree. */
function note(ctx, manifest, root, base, at, out) {
  for (const key of MARKDOWN_KEYS) {
    for (const value of pathsIn(manifest[key])) {
      const full = local(ctx, value, root, base, at, key);
      if (full) out.components.push(toPosix(path.relative(base, full)));
    }
  }
}

/** `{ components, plugins }`: paths (relative to `base`) that are plugin content. */
export function declared(ctx, base, files, place) {
  const out = { components: [], plugins: [] };
  for (const rel of files) {
    const parts = rel.toLowerCase().split('/');
    if (parts.at(-2) !== '.claude-plugin') continue;
    const root = path.join(base, ...rel.split('/').slice(0, -2));
    const at = place(rel);
    const json = quietJson(path.join(base, rel), base);
    if (!json) continue;
    if (parts.at(-1) === 'plugin.json') note(ctx, json, root, base, at, out);
    if (parts.at(-1) !== 'marketplace.json') continue;
    ctx.judged += 1;
    const under = typeof json.metadata?.pluginRoot === 'string' ? json.metadata.pluginRoot : '';
    if (json.plugins !== undefined && !Array.isArray(json.plugins)) ctx.cnm(at, 'plugins is not a list and was not judged');
    for (const entry of Array.isArray(json.plugins) ? json.plugins : []) {
      const name = safe(entry?.name ?? '?', 60);
      if (typeof entry?.source !== 'string') { ctx.cnm(at, `plugin "${name}" comes from a remote source; its content was not read`); continue; }
      const dir = local(ctx, entry.source.startsWith('.') ? entry.source : path.join(under, entry.source), root, base, at, `the source of plugin "${name}"`);
      if (!dir) continue;
      out.plugins.push(toPosix(path.relative(base, dir)));
      note(ctx, entry, dir, base, at, out);
      serversAndHooks(ctx, entry, base, at, dir);
    }
  }
  return out;
}

/** Language servers and monitors are commands the harness starts. */
export function judgeLsp(ctx, servers, at, dirs) {
  for (const server of Object.values(servers ?? {})) {
    if (typeof server?.command === 'string') judgeCommand(ctx, server, at, dirs, 'language server', server);
    else ctx.cnm(at, 'a language server entry has no command and was not analysed');
  }
}

export function judgeMonitors(ctx, value, at, dirs) {
  const list = Array.isArray(value) ? value : value?.monitors;
  if (!Array.isArray(list)) { ctx.cnm(at, 'monitors do not have the expected shape and were not judged'); return; }
  for (const monitor of list) {
    if (typeof monitor?.command === 'string') judgeCommand(ctx, { command: monitor.command }, at, dirs, 'monitor');
    else ctx.cnm(at, 'a monitor has no command and was not analysed');
  }
}

/** The `hooks`, `mcpServers`, `lspServers` and `monitors` of a manifest, inline or by path. */
export function serversAndHooks(ctx, manifest, base, at, pluginRoot, projectDir = null) {
  const dirs = { base, pluginRoot, projectDir, home: null };
  const judges = {
    hooks: (v) => judgeHooks(ctx, v.hooks ?? v, at, dirs),
    mcpServers: (v) => judgeMcp(ctx, v.mcpServers ?? v, at, { dirs }),
    lspServers: (v) => judgeLsp(ctx, v.lspServers ?? v, at, dirs),
    // A list written in the manifest arrives here one monitor at a time.
    monitors: (v) => judgeMonitors(ctx, Array.isArray(v) || 'monitors' in v ? v : [v], at, dirs),
  };
  for (const [key, judge] of Object.entries(judges)) {
    for (const value of [manifest[key]].flat().filter(Boolean)) {
      if (typeof value === 'object') { judge(value); continue; }
      const full = typeof value === 'string' ? local(ctx, value, pluginRoot, base, at, key) : null;
      const extra = full && readJson(ctx, full, base, { ...at, path: toPosix(path.relative(base, full)) });
      if (extra) judge(extra); else ctx.cnm(at, `the ${key} file named by the manifest was not read`);
    }
  }
}
