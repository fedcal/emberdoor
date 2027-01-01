/**
 * The table of where Emberdoor works (SUITE-1): read and validate scripts/data/surfaces.json and
 * check one plugin folder against it. Node standard library only, no network.
 *
 * A state is what a vendor page says about a component on a surface, never what Emberdoor measured;
 * `measured` is the separate record of that, and is null where nothing was measured.
 */
import fs from 'node:fs';
import path from 'node:path';

import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import { isDay } from '../../plugins/emberdoor-core/lib/plain-values.mjs';

export const DATA_REL = 'scripts/data/surfaces.json';
export const STATES = Object.freeze(['loads', 'ignored', 'refused', 'limited', 'not-documented']);
export const COMPONENTS = Object.freeze(['skills', 'agents', 'hooks', 'mcp', 'bin', 'extras']);
/** The targets the repository declares for itself: the only ones the pre-commit checks ask about. */
export const DECLARED_TARGETS = Object.freeze(['claude-code']);

const DAY_MS = 86_400_000;
const isPage = (v) => typeof v === 'string' && /^https:\/\/[^\s/]+\/\S*$/.test(v);

/** Every problem of the data, each naming its entry. `due` lists cells older than staleAfterDays. */
export function validateSurfaces(data, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const errors = [];
  const due = [];
  if (!Array.isArray(data?.surfaces) || !data.surfaces.length) return { errors: ['surfaces: must be a non-empty list'], due };
  if (!isDay(data.reviewed)) errors.push(`reviewed: must be a date YYYY-MM-DD, not ${JSON.stringify(data.reviewed)}`);
  if (!Number.isInteger(data.staleAfterDays) || data.staleAfterDays < 1) errors.push('staleAfterDays: must be a positive integer');
  const seen = new Set();
  for (const s of data.surfaces) {
    const id = s?.id ?? '(no id)';
    if (!/^[a-z0-9][a-z0-9-]*$/.test(s?.id ?? '')) errors.push(`${id}: id must be kebab-case`);
    if (seen.has(id)) errors.push(`${id}: listed twice`);
    seen.add(id);
    if (!s?.name) errors.push(`${id}: name is missing`);
    if (!s?.target) errors.push(`${id}: target is missing`);
    for (const part of COMPONENTS) {
      const cell = s?.components?.[part];
      const at = `${id}.${part}`;
      if (!cell) { errors.push(`${at}: no entry`); continue; }
      if (!STATES.includes(cell.state)) errors.push(`${at}: state ${JSON.stringify(cell.state)} is not one of ${STATES.join(', ')}`);
      if (!Array.isArray(cell.sources) || !cell.sources.length || !cell.sources.every(isPage)) errors.push(`${at}: no source address`);
      if (!isDay(cell.checkedOn)) errors.push(`${at}: no checkedOn date${cell.checkedOn === undefined ? '' : `: it says ${JSON.stringify(cell.checkedOn)}`}`);
      else if ((Date.parse(today) - Date.parse(cell.checkedOn)) / DAY_MS > data.staleAfterDays) due.push(`${at} (read ${cell.checkedOn})`);
    }
    const m = s?.measured;
    if (m !== null && !(m && isDay(m.date) && m.version && m.record && Array.isArray(m.components))) {
      errors.push(`${id}: measured must be null or { date, version, record, components }`);
    }
  }
  return { errors, due };
}

export function readSurfaces(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * What may be said about Emberdoor's rules on a surface, never more than the sources carry:
 *   holds        plugin hooks load and the kernel can be installed, both stated for this surface
 *   inferred     the same, with at least one of the two inferred from another page
 *   advises      a page says that hooks are ignored, or that the kernel cannot be installed
 *   unavailable  a page says that plugins are not available
 *   unknown      not established either way
 */
export function verdictOf(surface) {
  const { skills, hooks, bin } = surface.components;
  if (skills.state === 'refused' && hooks.state === 'refused') return 'unavailable';
  if (hooks.state === 'ignored' || (bin.state === 'refused' && !bin.inferred)) return 'advises';
  if (hooks.state === 'loads' && bin.state === 'loads') return hooks.inferred || bin.inferred ? 'inferred' : 'holds';
  return 'unknown';
}

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const json = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/** The parts a plugin folder has. Throws when it is not a plugin that can be read. */
export function pluginParts(dir) {
  const manifest = json(path.join(dir, '.claude-plugin', 'plugin.json'));
  const has = (rel) => isDir(path.join(dir, rel));
  const mcpFile = path.join(dir, '.mcp.json');
  const declared = manifest.mcpServers ?? (isFile(mcpFile) ? json(mcpFile) : null);
  const servers = typeof declared === 'object' && declared ? Object.values(declared.mcpServers ?? declared) : (declared ? [{ command: declared }] : []);
  return {
    skills: has('skills') || has('commands'),
    agents: has('agents'),
    hooks: Boolean(manifest.hooks) || isFile(path.join(dir, 'hooks', 'hooks.json')),
    mcp: servers.some((s) => s?.command),
    bin: has('bin'),
    extras: has('output-styles') || has('themes') || isFile(path.join(dir, '.lsp.json')) || Boolean(manifest.lspServers),
  };
}

const LABEL = Object.freeze({
  skills: 'skills', agents: 'agents', hooks: 'hooks', mcp: 'local MCP server', bin: 'top-level bin/', extras: 'output styles, themes, LSP servers',
});

/**
 * One row per selected surface: which parts of the plugin refuse it, are ignored or limited, or are
 * not documented. `target` null means every surface. An unknown target gives no rows.
 */
export function checkPlugin(dir, data, target = null) {
  const parts = pluginParts(dir);
  const present = COMPONENTS.filter((p) => parts[p]);
  return data.surfaces.filter((s) => target === null || s.target === target).map((s) => {
    const inState = (state) => present.filter((p) => s.components[p].state === state).map((p) => LABEL[p]);
    return {
      id: s.id, name: s.name, refused: inState('refused'), ignored: inState('ignored'),
      limited: inState('limited'), notDocumented: inState('not-documented'),
    };
  });
}

/** The repository gate: invalid data, or a plugin that a declared target refuses. */
export function checkSurfaces(root) {
  const file = path.join(root, DATA_REL);
  if (!fs.existsSync(file)) return [];
  let data;
  try { data = readSurfaces(file); } catch (e) { return [`${DATA_REL}: not readable JSON (${e.message})`]; }
  const problems = validateSurfaces(data).errors.map((e) => `${DATA_REL}: ${e}`);
  if (problems.length) return problems;
  const plugins = path.join(root, 'plugins');
  for (const name of pluginFolders(plugins)) {
    if (!isFile(path.join(plugins, name, '.claude-plugin', 'plugin.json'))) continue;
    for (const target of DECLARED_TARGETS) {
      for (const r of checkPlugin(path.join(plugins, name), data, target)) {
        if (r.refused.length) problems.push(`plugins/${name}: ${r.name} refuses it (${r.refused.join(', ')})`);
      }
    }
  }
  return problems;
}
